// Protein powder label-panel parser (FR-51, design W9).
//
// Reads ONLY label rows: "Label: value" lines and table rows ("Protein (g) | 75.8 | 25").
// A marketing sentence has no label, so it can never produce a fact, even if it holds numbers
// ("Packed with 30g protein per scoop!"). Each fact is { key, value, confidence, snippet }.
//
// Keys: proteinPerServingG, proteinPer100g, servingSizeG, servingsPerPack, addedSugarG, proteinSource.

const { htmlToLines } = require('./text');

// "Label: value" with a short, letters-only label (digits in the label mean it's prose).
const LABEL_ROW = /^([A-Za-z][A-Za-z ()/&.%'-]{1,45}?)\s*:\s*(.+)$/;
const NUM = /^\s*(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams?)?\b/i;
const PER_SERVING = /per\s*(serv(?:ing|e)|scoop)/i;
const PER_100 = /per\s*100\s*g/i;
const SERVING_G = /per\s*(?:serv(?:ing|e)|scoop)\s*\(\s*(\d+(?:\.\d+)?)\s*g\s*\)/i;
// A nutrition-panel heading without a colon, e.g. "Nutritional information per serving (35 g)".
const PANEL_HEADING = /^nutrition(?:al)?\s+(?:information|facts|values?)\b.*\bper\s*(?:serv(?:ing|e)|scoop)/i;

// Protein ingredients, longest names first (the regex picks the first alternative that matches).
const SOURCES = [
  [/whey protein blend/, 'whey-blend', 'whey'],
  [/whey protein isolate|whey isolate/, 'whey-isolate', 'whey'],
  [/whey protein concentrate|whey concentrate/, 'whey-concentrate', 'whey'],
  [/micellar casein|casein(?:ate)?|milk protein(?: concentrate| isolate)?/, 'casein', 'milk'],
  [/egg white(?: protein)?(?: powder)?|egg albumin/, 'egg', 'egg'],
  [/soy(?:a)? protein(?: isolate)?/, 'soy-isolate', 'soy'],
  [/pea protein(?: isolate)?/, 'pea', 'pea'],
  [/(?:brown )?rice protein/, 'brown-rice', 'rice'],
  [/yeast protein/, 'yeast', 'yeast'],
  [/mycoprotein|fungal protein/, 'mycoprotein', 'fungal'],
  [/whey protein/, 'whey-blend', 'whey'],
];
const SOURCE_RE = new RegExp(SOURCES.map(([re]) => `(${re.source})`).join('|'), 'gi');

const num = (s) => {
  const m = String(s || '').match(NUM);
  return m ? Number(m[1]) : null;
};
const snip = (line) => line.slice(0, 160);

// Protein source from the ingredient list. FSSAI requires descending order by weight, so the
// first protein listed is the main one. Several kinds (whey + soy + pea…) → low confidence (review).
function parseSource(value) {
  const hits = [];
  for (const m of value.matchAll(SOURCE_RE)) {
    const i = m.slice(1).findIndex((g) => g !== undefined);
    hits.push({ source: SOURCES[i][1], family: SOURCES[i][2] });
  }
  if (!hits.length) return null;
  const families = [...new Set(hits.map((h) => h.family))];
  if (families.length === 1 && families[0] === 'whey') {
    const kinds = new Set(hits.map((h) => h.source));
    return { value: kinds.size > 1 ? 'whey-blend' : hits[0].source, confidence: 'high' };
  }
  if (families.length === 1) return { value: hits[0].source, confidence: 'high' };
  if (families.length === 2 && families.includes('pea') && families.includes('rice')) {
    return { value: 'pea-rice', confidence: 'high' };
  }
  return { value: hits[0].source, confidence: 'low' };
}

const SANE = {
  proteinPerServingG: (v) => v > 0 && v <= 80,
  proteinPer100g: (v) => v > 0 && v <= 100,
  servingSizeG: (v) => v >= 5 && v <= 200,
  servingsPerPack: (v) => Number.isInteger(v) && v >= 1 && v <= 500,
  addedSugarG: (v) => v >= 0 && v <= 100,
};

function parse(input) {
  const lines = Array.isArray(input) ? input : htmlToLines(input);
  const facts = [];
  const add = (key, value, confidence, line) => {
    if (value == null) return;
    if (SANE[key] && !SANE[key](value)) return;
    facts.push({ key, value, confidence, snippet: snip(line) });
  };
  let columns = null; // { per100, perServing } from a table header row
  let perServingPanel = false; // a heading said the panel is per serving

  for (const line of lines) {
    let label;
    let values;
    const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
    if (cells.length >= 2) {
      [label, ...values] = cells;
      const per100 = values.findIndex((v) => PER_100.test(v));
      const perServing = values.findIndex((v) => PER_SERVING.test(v));
      if (per100 >= 0 || perServing >= 0) { // header row: remember the columns
        columns = { per100, perServing };
        const sz = values[perServing]?.match(SERVING_G);
        if (sz) add('servingSizeG', Number(sz[1]), 'high', line);
        continue;
      }
    } else {
      const m = line.match(LABEL_ROW);
      if (!m) {
        if (PANEL_HEADING.test(line)) {
          perServingPanel = true;
          const sz = line.match(SERVING_G);
          if (sz) add('servingSizeG', Number(sz[1]), 'high', line);
        }
        continue; // prose: never a fact
      }
      label = m[1];
      values = [m[2]];
    }
    const L = label.toLowerCase().trim();

    // Value read from a nutrient row: by column if the table has a header, else by context.
    const nutrient = (perServingKey, per100Key) => {
      if (columns && values.length >= 2) {
        if (columns.perServing >= 0) add(perServingKey, num(values[columns.perServing]), 'high', line);
        if (per100Key && columns.per100 >= 0) add(per100Key, num(values[columns.per100]), 'high', line);
        return;
      }
      const v = num(values[0]);
      if (PER_100.test(L)) { if (per100Key) add(per100Key, v, 'high', line); return; }
      const sure = PER_SERVING.test(L) || perServingPanel || (columns && columns.perServing >= 0 && columns.per100 < 0);
      add(perServingKey, v, sure ? 'high' : 'low', line);
    };

    if (/^protein\b/.test(L) && !/source|blend|isolate|concentrate|type/.test(L)) {
      nutrient('proteinPerServingG', 'proteinPer100g');
    } else if (/^added sugars?\b/.test(L)) {
      nutrient('addedSugarG', null);
    } else if (/^(?:no\.? of |number of )?servings(?: per (?:pack|container|jar|pouch|bottle|tub|box))?$/.test(L)) {
      add('servingsPerPack', num(values[0]), 'high', line);
    } else if (/^pack size$|^net (?:wt|weight|quantity)/.test(L)) {
      const m = values[0].match(/\(\s*(\d+)\s*servings?\s*\)/i);
      if (m) add('servingsPerPack', Number(m[1]), 'high', line);
    } else if (/^(?:serving size|serve size|scoop size|per serving)$/.test(L)) {
      const m = values[0].match(/(\d+(?:\.\d+)?)\s*g\b/i);
      if (m) add('servingSizeG', Number(m[1]), 'high', line);
    } else if (/^(?:recommended usage|directions(?: for use)?|how to use|suggested use)$/.test(L)) {
      // Directions are not the nutrition panel: a scoop weight found here needs a human check.
      const m = values[0].match(/scoop\s*\(\s*(?:approx\.?\s*|about\s*)?(\d+(?:\.\d+)?)\s*g\s*\)/i);
      if (m) add('servingSizeG', Number(m[1]), 'low', line);
    } else if (/highlights/.test(L) && PER_SERVING.test(L)) {
      const m = values[0].match(/(\d+(?:\.\d+)?)\s*g\s+(?:of\s+)?protein\b/i);
      if (m) add('proteinPerServingG', Number(m[1]), 'high', line);
    } else if (/^(?:list of )?ingredients$/.test(L)) {
      const s = parseSource(values[0]);
      if (s) add('proteinSource', s.value, s.confidence, line);
    }
  }
  return dedupe(facts);
}

// One fact per key. Two different values for the same key → keep the first, mark it low (review).
function dedupe(facts) {
  const byKey = new Map();
  for (const f of facts) {
    const prev = byKey.get(f.key);
    if (!prev) byKey.set(f.key, { ...f });
    else if (prev.value !== f.value) prev.confidence = 'low';
    else if (f.confidence === 'high') prev.confidence = 'high';
  }
  return [...byKey.values()];
}

const KEYS = ['proteinPerServingG', 'proteinPer100g', 'servingSizeG', 'servingsPerPack', 'addedSugarG', 'proteinSource'];

module.exports = { parse, parseSource, KEYS };

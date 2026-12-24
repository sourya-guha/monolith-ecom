// Decides whether a feed product belongs on Sanavia and in which category TYPE of the tree
// (backend/seed/categoryTree.js, FR-48). Only Tier 1 type slugs can be returned.
// Products that break the content rules (spec.md "Content and compliance") or fit no existing
// category are dropped and never stored. Returns { category } or { skip: reason }.

// Content rules: kids, pregnancy, weight loss / fat burners, testosterone / libido, sexual wellness,
// "cure"-style ayurvedic formulas, disease-targeted products.
const RULE_BREAKER = new RegExp([
  String.raw`\bkids?\b`, 'kids’', String.raw`\bchild`, String.raw`\bbaby`, String.raw`\binfant`, String.raw`\bjunior\b`, String.raw`\bjr\.?\b`, String.raw`\bteen`,
  'prenatal', 'pregnan', 'lactat',
  String.raw`fat ?burn`, 'fatmelt', String.raw`\bburner`, String.raw`weight ?loss`, String.raw`weight ?management`, String.raw`\bslim`, 'garcinia', String.raw`\bketo\b`, 'leanfast', String.raw`\bdetox`, 'tummy trimmer', 'sweat belt', 'body shaper',
  'testo', 'tongkat', 'fadogia', 'tribulus', 'libido', 'libivaid', 'shukra', 'safed musli', 'kaunch', 'kapikachhu', 'shilajit', 'menizin', 'saw palmetto', String.raw`\bstamina`,
  'sexual', 'prosta',
  String.raw`\bcure`, 'diabet', 'gluco', 'piles', 'thyro', 'pcos', 'pmos', 'cardiovaid', 'livervaid', 'kidney', 'ayurved', String.raw`vaid\b`,
].join('|'), 'i');

// Not a real, standalone product: bundles, samples, gifts, refurbished or channel-specific duplicates.
const NOT_A_PRODUCT = /\bcombo\b|pack of [2-9]|\bset of [2-9]|\bsample\b|\btrial\b|gift ?card|wallet|\bfree\b|\bfreebie|refurb|\bREF\b|prebook|pre-book|marketplace|\bdeal\b|exclusive|\bmerch\b|tote|paper bag|pen stand|paper weight|pet bowl|\bbenchmark\b|\bx fitpass|enterprise client|unidays|step set go|super savers|aditya birla|specsmakers|\bABHI\b/i;

// Same model listed several times (colour editions, promo copies): "NoiseFit Halo 3 Smartwatch - Blue Tokai".
// Gadget listings are grouped by model; supplements and sleep products keep their own titles (sizes differ).
const MODEL_GROUPED = new Set(['smartwatch', 'fitness-band', 'smart-ring']);
function modelKey(item, category) {
  if (!MODEL_GROUPED.has(category)) return `${item.domain}|${item.handle}`;
  const model = item.title.toLowerCase()
    .replace(/\s+[-–|]\s+.*$/, '')          // " - Blue Tokai", " | Limited"
    .replace(/\s+x\s+.*$/, '')              // " X Fitpass"
    .replace(/smart ?watch|with ai pro|\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  return `${item.domain}|${category}|${model}`;
}

// Accessories that share a keyword with a category ("Smartwatch strap", "Mattress protector").
const ACCESSORY = /strap|charger|cable|protector|\bcover\b|\bcase\b|screen guard|\bdock\b|\bstand\b|replacement|\btopper\b|\bfoundation\b|\bsheet\b|bedsheet|\bcomforter|\bblanket|\bduvet/i;

// Category rules, checked in order. `stores` limits a rule to the stores it was written for
// (null = any store). `re` is tested against "title + product type"; `not` excludes look-alikes.
const RULES = [
  { category: 'protein', stores: 'supplement',
    re: /\bwhey\b|protein powder|plant[- ]?based protein|plant protein|vegan protein|pea protein|soy protein|yeast protein|\bprotein\b.*\b(isolate|blend)\b|^whey protein$/i,
    not: /chips|\bbars?\b|cookie|wafer|meal shake|gainer|collagen|shaker|bottle/i },
  { category: 'multivitamin', stores: 'supplement', re: /multi-?vitamin|multivit/i },
  { category: 'omega-3', stores: 'supplement',
    re: /omega[- ]?3|fish oil|krill oil|flaxseed oil/i, not: /juice|powder|cooking/i },
  { category: 'smart-ring', stores: null, re: /smart ?ring|\bluna ring\b|\bnoise ring\b/i },
  { category: 'fitness-band', stores: null, re: /fitness tracker|fitness band|smart ?band/i, not: /resistance|sweat|wrist band support|head ?band|waist ?band/i },
  { category: 'smartwatch', stores: null, re: /smart ?watch|\bwatch\b/i, not: /watch ?strap|watch charger|kids/i },
  { category: 'yoga-mat', stores: null, re: /yoga mat/i, not: /\bbag\b|strap only/i },
  { category: 'dumbbells', stores: null, re: /dumbbell/i, not: /rack|\bstand\b/i },
  { category: 'treadmill', stores: null, re: /treadmill/i, not: /\bmat\b|lubricant|belt/i },
  { category: 'smart-scale', stores: null, re: /smart (weighing )?scale|body fat scale|bmi scale|bluetooth scale/i },
  // v2: sleep accessories that the mattress rule below would drop as accessories.
  { category: 'mattress-protector', stores: 'sleep', re: /mattress protector/i },
  { category: 'mattress-topper', stores: 'sleep', re: /mattress topper|\btopper\b/i },
  { category: 'mattress', stores: 'sleep', re: /mattress/i },
  { category: 'pillow', stores: 'sleep', re: /pillow/i, not: /pillow ?cover|pillow ?case|pillowcase/i },

  // ---- v2 tree types (T9.8). After the v1 rules, so v1 products keep their categories. ----
  // Sports nutrition and foods: matched anywhere in the title.
  { category: 'mass-gainer', stores: 'supplement', re: /mass gainer|weight gainer|\bgainer\b/i },
  { category: 'creatine', stores: 'supplement', re: /creatine/i },
  { category: 'bcaa-eaa', stores: 'supplement', re: /\bbcaa|\beaa\b/i },
  { category: 'glutamine', stores: 'supplement', re: /glutamine/i },
  { category: 'beta-alanine', stores: 'supplement', re: /beta[- ]?alanine/i },
  { category: 'pre-workout', stores: 'supplement', re: /pre-?workout/i },
  { category: 'electrolytes', stores: 'supplement', re: /electrolyte/i },
  { category: 'protein-bars', stores: 'supplement', re: /protein bars?\b/i },
  { category: 'peanut-butter', stores: 'supplement', re: /peanut butter/i },
  { category: 'oats-muesli', stores: 'supplement', re: /\boats\b|muesli/i },
  { category: 'sugar-substitutes', stores: 'supplement', re: /stevia|monk fruit|sweetener/i },
  // Single nutrients and botanicals: only when the title LEADS with the ingredient (leadText), so
  // combinations are filed under their main ingredient and passing mentions don't count.
  ...[
    ['calcium', /^calcium/], ['magnesium', /^magnesium/], ['zinc', /^zinc/], ['iron', /^iron\b/],
    ['selenium', /^selenium/], ['potassium', /^potassium/],
    ['vitamin-d3', /^(vitamin )?d3\b|^vitamin d\b/], ['vitamin-b12', /^(vitamin )?b12\b|^methylcobalamin|^(vitamin )?b[- ]complex/],
    ['vitamin-c', /^vitamin c\b/], ['vitamin-e', /^vitamin e\b/], ['biotin', /^biotin/],
    ['evening-primrose-oil', /^evening primrose/], ['probiotics', /^probiotic/],
    ['prebiotic-fibre', /^(psyllium|isabgol|prebiotic|inulin)/], ['digestive-enzymes', /^digestive enzyme/],
    ['glucosamine-chondroitin', /^glucosamine/], ['collagen', /^(marine |bovine |hydroly[sz]ed )?collagen/],
    ['ashwagandha', /^ashwagandha/], ['curcumin', /^(curcumin|turmeric)/], ['spirulina', /^spirulina/],
    ['moringa', /^moringa/], ['wheatgrass', /^wheat ?grass/], ['green-tea-extract', /^green tea extract/],
    ['mushroom-extracts', /^(lion['’]?s mane|reishi|cordyceps|shiitake)/], ['coq10', /^(coq10|co-?enzyme q10)/],
    ['melatonin', /^melatonin/], ['l-theanine', /^l-?theanine/], ['cranberry', /^cranberry/], ['citrulline', /^l-?citrulline/],
  ].map(([category, re]) => ({ category, stores: 'supplement', re, lead: true })),
  // Fitness gear, supports and massagers.
  { category: 'kettlebells', stores: 'gear', re: /kettle ?bell/i },
  { category: 'resistance-bands', stores: 'gear', re: /resistance (band|tube)|\bloop bands?\b|resistance band/i },
  { category: 'foam-roller', stores: 'gear', re: /foam roller/i },
  { category: 'pull-up-bar', stores: 'gear', re: /pull[- ]?up bar|chin[- ]?up bar/i },
  { category: 'ab-roller', stores: 'gear', re: /ab (roller|wheel)/i },
  { category: 'skipping-rope', stores: 'gear', re: /skipping rope|jump rope/i },
  { category: 'hand-grippers', stores: 'gear', re: /hand grip/i },
  { category: 'yoga-blocks-straps', stores: 'gear', re: /yoga block/i },
  { category: 'weight-bench', stores: 'gear', re: /weight bench|gym bench|workout bench/i },
  { category: 'exercise-bike', stores: 'gear', re: /exercise bike|spin bike|exercise cycle/i },
  { category: 'shakers-bottles', stores: 'gear', re: /shaker/i },
  { category: 'lifting-gloves-belts', stores: 'gear', re: /gym gloves|lifting gloves|weight ?lifting belt|lifting belt/i },
  { category: 'orthopaedic-supports', stores: 'gear', re: /(knee|back|wrist|ankle|elbow) (support|brace|cap)|lumbar (support|belt)/i },
  { category: 'massage-gun', stores: 'gear', re: /massage gun|massager gun|percussion massager/i },
  { category: 'neck-shoulder-massager', stores: 'gear', re: /neck (and |& )?shoulder massager|neck massager/i },
  { category: 'foot-massager', stores: 'gear', re: /foot massager/i },
  { category: 'eye-massager', stores: 'gear', re: /eye massager/i },
];

// Store items that share a nutrient name but aren't supplements ("Biotin Shampoo", merch). v2 supplement rules only.
const NOT_SUPPLEMENT = /shampoo|conditioner|serum|face ?wash|\bcream\b|lotion|\bsoap\b|magnet/i;

// Title without the brand in front and filler words, for the 'lead' rules: "Pure Nutrition Magnesium Glycinate" → "magnesium glycinate".
const LEAD_FILLER = /^(organic|micronised|micronized|chelated|premium|advanced|extra strength|high strength|plant[- ]based|vegan|natural|pure|women['’]?s|men['’]?s)\s+/;
function leadText(item) {
  let t = String(item.title || '').toLowerCase();
  const vendor = String(item.vendor || '').toLowerCase();
  if (vendor && t.startsWith(vendor)) t = t.slice(vendor.length);
  t = t.replace(/^[^a-z0-9]+/, '').replace(/^(pure nutrition|swisse|neuherbs|wellbeing nutrition|steadfast|nxtshift)\s+/, '');
  for (let i = 0; i < 3 && LEAD_FILLER.test(t); i++) t = t.replace(LEAD_FILLER, '');
  return t;
}

// Rules may only point at Tier 1 types of the tree (Tier 2 is never imported; groups hold no products).
const { TREE } = require('../../seed/categoryTree');
const TIER1_TYPES = new Set(TREE.filter((g) => g.tier === 1).flatMap((g) => g.types.map((t) => t.slug)));

// Which rule groups each store may use.
const STORE_GROUP = {
  'purenutrition.in': 'supplement', 'steadfastnutrition.in': 'supplement', 'swisse.co.in': 'supplement',
  'neuherbs.com': 'supplement', 'bigmusclesnutrition.com': 'supplement', 'wellbeingnutrition.com': 'supplement',
  'mysleepwell.com': 'sleep', 'sleepycat.in': 'sleep', 'kurlon.com': 'sleep',
  'gonoise.com': 'gear', 'boldfit.com': 'gear', 'boat-lifestyle.com': 'gear', 'goboult.co.in': 'gear',
};

function classify(item) {
  const text = `${item.title} ${item.variantTitle || ''}`;
  const withType = `${text} ${item.productType || ''}`;
  if (RULE_BREAKER.test(withType)) return { skip: 'content rules' };
  if (NOT_A_PRODUCT.test(text)) return { skip: 'not a standalone product' };
  if (!(item.price > 0)) return { skip: 'no price' };
  if (!item.images || !item.images.length) return { skip: 'no image' };
  const group = STORE_GROUP[item.domain];
  for (const r of RULES) {
    if (r.stores && r.stores !== group) continue;
    if (!TIER1_TYPES.has(r.category)) continue;
    if (!(r.lead ? r.re.test(leadText(item)) : r.re.test(withType))) continue;
    if (r.not && r.not.test(withType)) continue;
    if (r.v2 && r.stores === 'supplement' && NOT_SUPPLEMENT.test(text)) return { skip: 'not a supplement' };
    if (ACCESSORY.test(text) && !/mattress|pillow/.test(r.category)) return { skip: 'accessory' };
    if (r.category === 'mattress' && ACCESSORY.test(text)) return { skip: 'accessory' };
    return { category: r.category };
  }
  return { skip: 'no matching category' };
}

// Classifies a store's items and keeps one listing per model (in stock first, then cheapest).
function selectProducts(items) {
  const best = new Map();
  const skipped = {};
  for (const item of items) {
    const r = classify(item);
    if (!r.category) { skipped[r.skip] = (skipped[r.skip] || 0) + 1; continue; }
    const key = modelKey(item, r.category);
    const cur = best.get(key);
    const better = !cur
      || (item.inStock && !cur.item.inStock)
      || (item.inStock === cur.item.inStock && item.price < cur.item.price);
    if (cur && better) skipped['duplicate listing'] = (skipped['duplicate listing'] || 0) + 1;
    else if (cur) { skipped['duplicate listing'] = (skipped['duplicate listing'] || 0) + 1; continue; }
    best.set(key, { item, category: r.category });
  }
  return { selected: [...best.values()], skipped };
}

// Rules added for the v2 tree (everything after the v1 pillow rule) get the NOT_SUPPLEMENT check.
RULES.slice(RULES.findIndex((r) => r.category === 'pillow') + 1).forEach((r) => { r.v2 = true; });

module.exports = { classify, selectProducts, leadText, RULES, TIER1_TYPES, STORE_GROUP, RULE_BREAKER, NOT_A_PRODUCT };

// Decides whether a feed product belongs on Sanavia and in which EXISTING category.
// Products that break the content rules (spec.md "Content and compliance") or fit no existing
// category are dropped and never stored. Returns { category } or { skip: reason }.

// Content rules: kids, pregnancy, weight loss / fat burners, testosterone / libido, sexual wellness,
// "cure"-style ayurvedic formulas, disease-targeted products.
const RULE_BREAKER = new RegExp([
  String.raw`\bkids?\b`, 'kids’', String.raw`\bchild`, String.raw`\bbaby`, String.raw`\binfant`, String.raw`\bjunior\b`, String.raw`\bjr\.?\b`, String.raw`\bteen`,
  'prenatal', 'pregnan', 'lactat',
  String.raw`fat ?burn`, 'fatmelt', String.raw`\bburner`, String.raw`weight ?loss`, String.raw`\bslim`, 'garcinia', String.raw`\bketo\b`, 'leanfast', String.raw`\bdetox`, 'tummy trimmer', 'sweat belt', 'body shaper',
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
  { category: 'mattress', stores: 'sleep', re: /mattress/i },
  { category: 'pillow', stores: 'sleep', re: /pillow/i, not: /pillow ?cover|pillow ?case|pillowcase/i },
];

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
    if (!r.re.test(withType)) continue;
    if (r.not && r.not.test(withType)) continue;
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

module.exports = { classify, selectProducts, STORE_GROUP, RULE_BREAKER, NOT_A_PRODUCT };

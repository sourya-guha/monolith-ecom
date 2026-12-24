// T10.2: protein label-fact parser, write rules and the extractFacts dry run (memory DB, no network).
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const Store = require('../models/Store');
const FactReview = require('../models/FactReview');
const { extractFacts, hashText, planFactWrites, applyFacts, hitRate } = require('../services/feeds/facts');
const { parseSource, KEYS } = require('../services/feeds/facts/protein-powder');
const { htmlToLines } = require('../services/feeds/facts/text');
const { runExtract } = require('../scripts/extractFacts');

const real = require('./fixtures/protein/real.json').fixtures;
const synthetic = require('./fixtures/protein/synthetic.json').fixtures;

const asMap = (facts) => Object.fromEntries(facts.map((f) => [f.key, { value: f.value, confidence: f.confidence }]));
const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

test('fixtures: at least 15 real label panels', () => {
  assert.ok(real.length >= 15, `only ${real.length} real fixtures`);
});

for (const fx of [...real, ...synthetic]) {
  test(`fixture ${fx.id}`, () => {
    assert.deepStrictEqual(sorted(asMap(extractFacts('protein', fx.html))), sorted(fx.expected));
  });
}

test('marketing sentences never produce a fact', () => {
  const sentences = [
    'Each serving provides 26g of protein from whey protein isolate, whey protein concentrate and micellar casein.',
    'The Whey supplement is enriched with 5.5 grams of BCAA and 24 grams of protein per scoop.',
    'This affordable whey protein provides 24g of fast-release concentrate per 35g sachet for quick absorption.',
    'LivRaw Protein delivers 27g of whey protein isolate in every 30g sachet, ensuring a massive 90% protein concentration.',
    'Each 1kg pouch (33 servings) is designed to complement your daily protein intake.',
    'The formulation contains no added sugar, no cholesterol, no palm oil and no trans fat.',
    'Packed with 30g protein per scoop!',
    'Why choose us: 24g protein in every scoop and 30 servings of pure gains',
    'Get 25 servings of pure gains: shop now',
    'Our promise: Protein 30g, Servings 40, Added sugar 0g',
    'Ingredients you can trust, sourced from grass-fed whey isolate.',
  ];
  for (const s of sentences) {
    assert.deepStrictEqual(extractFacts('protein', `<p>${s}</p>`), [], s);
  }
});

test('the same sentence works once it is a real label row', () => {
  const facts = asMap(extractFacts('protein', '<p>Serving Size: 30 g</p><p>Servings per container: 33</p>'));
  assert.deepStrictEqual(facts, {
    servingSizeG: { value: 30, confidence: 'high' }, servingsPerPack: { value: 33, confidence: 'high' },
  });
});

test('every fact keeps its label row as the snippet, at most 160 chars', () => {
  for (const fx of [...real, ...synthetic]) {
    for (const f of extractFacts('protein', fx.html)) {
      assert.ok(f.snippet.length <= 160);
      assert.ok(htmlToLines(fx.html).some((l) => l.startsWith(f.snippet.slice(0, 40))), f.snippet);
    }
  }
});

test('parseSource: first listed wins, mixed kinds are low confidence', () => {
  assert.deepStrictEqual(parseSource('Whey Protein Isolate, Whey Protein Concentrate, Cocoa'), { value: 'whey-blend', confidence: 'high' });
  assert.deepStrictEqual(parseSource('Pea Protein, Brown Rice Protein'), { value: 'pea-rice', confidence: 'high' });
  assert.deepStrictEqual(parseSource('Micellar Casein, Cocoa'), { value: 'casein', confidence: 'high' });
  assert.deepStrictEqual(parseSource('Egg White Powder, Cocoa'), { value: 'egg', confidence: 'high' });
  assert.deepStrictEqual(parseSource('Soy Protein Isolate, Whey Protein Concentrate'), { value: 'soy-isolate', confidence: 'low' });
  assert.strictEqual(parseSource('Cocoa Powder, Sucralose'), null);
});

test('unknown type: no parser, no facts', () => {
  assert.deepStrictEqual(extractFacts('mattress', '<p>Protein (g): 20</p>'), []);
});

test('hashText is stable and changes with the text', () => {
  assert.strictEqual(hashText('<p>a</p>'), hashText('<p>a</p>'));
  assert.notStrictEqual(hashText('<p>a</p>'), hashText('<p>b</p>'));
  assert.match(hashText('x'), /^[0-9a-f]{40}$/);
});

test('planFactWrites: admin never overwritten, low → review, different saved value → conflict', () => {
  const product = {
    specs: new Map([['servingSizeG', 30], ['servingsPerPack', 20]]),
    factSources: new Map([['servingSizeG', { level: 'admin' }], ['servingsPerPack', { level: 'L' }]]),
  };
  const plan = planFactWrites(product, [
    { key: 'servingSizeG', value: 33, confidence: 'high' },
    { key: 'servingsPerPack', value: 30, confidence: 'high' },
    { key: 'proteinPerServingG', value: 22, confidence: 'low' },
    { key: 'proteinSource', value: 'whey-blend', confidence: 'high' },
  ]);
  assert.deepStrictEqual(plan.skipped.map((f) => f.key), ['servingSizeG']);
  assert.deepStrictEqual(plan.review.map((f) => [f.key, f.reason]), [['servingsPerPack', 'conflict'], ['proteinPerServingG', 'low-confidence']]);
  assert.deepStrictEqual(plan.set.map((f) => f.key), ['proteinSource']);
});

test('applyFacts saves specs with level L, queues reviews once, stores only the hash', async () => {
  const cat = await Category.create({ name: 'Protein', slug: 'protein' });
  const p = await Product.create({ title: 'W', slug: 'w', categoryId: cat._id });
  const html = synthetic[0].html.replace('Servings per container: 30', 'Servings per container: 30</p><p>Protein per serving: 21 g');
  const facts = extractFacts('protein', html);
  const url = 'https://www.example-store.in/products/synthetic-whey';
  await applyFacts(p, facts, { url, sourceHash: hashText(html) });
  await applyFacts(await Product.findById(p._id), facts, { url, sourceHash: hashText(html) }); // rerun: no duplicate review

  const got = (await Product.findById(p._id)).toObject({ flattenMaps: true });
  assert.strictEqual(got.specs.proteinPer100g, 75.8);
  assert.strictEqual(got.specs.proteinSource, 'whey-concentrate');
  assert.strictEqual(got.factSources.proteinSource.level, 'L');
  assert.strictEqual(got.factSources.proteinSource.url, url);
  assert.strictEqual(got.sourceHash, hashText(html));
  assert.strictEqual(got.specs.proteinPerServingG, undefined); // 25 vs 21 on the same label → low → review
  const reviews = await FactReview.find({ productId: p._id });
  assert.strictEqual(reviews.length, 1);
  assert.strictEqual(reviews[0].key, 'proteinPerServingG');
  assert.strictEqual(reviews[0].reason, 'low-confidence');

  // FR-50: no field holds the store text.
  const json = JSON.stringify(got);
  assert.ok(!json.includes('Fuel your gains'), 'marketing text leaked into the product');
  assert.ok(!json.includes('Emulsifier'), 'ingredient text leaked into the product');
});

test('extractFacts script: dry run reports hit rates and writes nothing', async () => {
  const cat = await Category.create({ name: 'Protein', slug: 'protein' });
  const store = await Store.create({ name: 'Pure', slug: 'pure', domain: 'purenutrition.in' });
  const fixtures = real.filter((f) => f.id.startsWith('purenutrition.in/'));
  const items = [];
  for (const [i, fx] of fixtures.entries()) {
    const handle = fx.id.split('/')[1];
    const p = await Product.create({ title: handle, slug: `p${i}`, categoryId: cat._id, status: 'published' });
    await Offer.create({ productId: p._id, storeId: store._id, storeUrl: fx.storeUrl, price: 1000, source: 'feed' });
    items.push({ handle, body_html: fx.html });
  }
  let calls = 0;
  const fetchStore = async (domain) => { calls++; assert.strictEqual(domain, 'purenutrition.in'); return items; };

  const dry = await runExtract({ typeSlug: 'protein', fetchStore });
  assert.strictEqual(calls, 1); // one fetch per store
  assert.strictEqual(dry.withText, fixtures.length);
  assert.deepStrictEqual(Object.keys(dry.hitRate), KEYS);
  assert.ok(dry.hitRate.proteinSource.high + dry.hitRate.proteinSource.low >= 8);
  assert.strictEqual(await FactReview.countDocuments(), 0);
  assert.strictEqual(await Product.countDocuments({ sourceHash: { $exists: true } }), 0);

  // --commit saves, and a second commit skips products whose text hash is unchanged.
  const first = await runExtract({ typeSlug: 'protein', fetchStore, commit: true });
  assert.ok(first.set > 0 && first.review > 0);
  const second = await runExtract({ typeSlug: 'protein', fetchStore, commit: true });
  assert.strictEqual(second.unchanged, fixtures.length);
  assert.strictEqual(second.set, 0);
});

test('a store that fails is reported, the run still finishes', async () => {
  const cat = await Category.create({ name: 'Protein', slug: 'protein' });
  const store = await Store.create({ name: 'S', slug: 's', domain: 'steadfastnutrition.in' });
  const p = await Product.create({ title: 'x', slug: 'x', categoryId: cat._id, status: 'published' });
  await Offer.create({ productId: p._id, storeId: store._id, storeUrl: 'https://www.steadfastnutrition.in/products/x', price: 1, source: 'feed' });
  const r = await runExtract({ typeSlug: 'protein', fetchStore: async () => { throw new Error('HTTP 403'); } });
  assert.deepStrictEqual(r.storesFailed, ['steadfastnutrition.in: HTTP 403']);
  assert.strictEqual(r.withText, 0);
});

test('hit rate over all real fixtures (reported to the owner)', () => {
  const rates = hitRate(real.map((f) => extractFacts('protein', f.html)), KEYS);
  const line = Object.entries(rates).map(([k, r]) => `${k} ${(r.rate * 100).toFixed(0)}% (high ${r.high}, low ${r.low})`).join('; ');
  console.log(`# protein hit rate over ${real.length} real fixtures: ${line}`);
  assert.strictEqual(rates.proteinSource.total, real.length);
});

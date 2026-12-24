const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const cuelinks = require('../services/cuelinks');
const { normalise } = require('../services/feeds/shopify');
const { classify, selectProducts } = require('../services/feeds/classify');
const { importStore } = require('../services/feeds/importFeed');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);
beforeEach(() => {
  cuelinks.convertLink = async (u) => ({ trackingUrl: `https://linksredirect.com/?cid=1&url=${encodeURIComponent(u)}`, affiliated: true });
});

let nextId = 1;
const variant = (title, price, available = true, compare = null) => ({ id: nextId++, title, price: String(price), available, compare_at_price: compare });
const raw = (title, { type = '', variants = [variant('Default Title', 999)], images = [{ src: '//cdn/x.jpg' }], handle } = {}) => ({
  id: nextId++, title, handle: handle || title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  vendor: 'Vendor', product_type: type, tags: [], images, variants,
});
const item = (domain, title, opts) => normalise(domain, raw(title, opts));

test('variant choice: cheapest in-stock regular pack, never a trial size', () => {
  const p = raw('Incredible Whey', { variants: [
    variant('Chocolate / 2 Sachets', 460), variant('Chocolate / 6 Sachets', 1380),
    variant('Chocolate / 30 Sachets', 6900), variant('Chocolate / 60 Sachets', 13800), variant('Vanilla / 30 Sachets', 4500, false),
  ] });
  const n = normalise('steadfastnutrition.in', p);
  assert.strictEqual(n.variantTitle, 'Chocolate / 30 Sachets');
  assert.strictEqual(n.price, 6900);
  assert.match(n.storeUrl, /^https:\/\/www\.steadfastnutrition\.in\/products\/incredible-whey\?variant=\d+$/);
  assert.strictEqual(n.images[0], 'https://cdn/x.jpg');
  const single = normalise('kurlon.com', raw('Pure Coir Mattress', { variants: [variant('Default Title', 7000, true, 9000)] }));
  assert.strictEqual(single.mrp, 9000);
  assert.ok(!single.storeUrl.includes('?variant='));
});

test('maps to existing categories only, per store group', () => {
  assert.deepStrictEqual(classify(item('purenutrition.in', 'Whey Protein Blend Powder - Chocolate (2kg)')), { category: 'protein' });
  assert.deepStrictEqual(classify(item('swisse.co.in', 'Swisse Fish Oil Omega 3 - 1000mg')), { category: 'omega-3' });
  assert.deepStrictEqual(classify(item('neuherbs.com', 'Neuherbs Multivitamin Daily Tablets')), { category: 'multivitamin' });
  assert.deepStrictEqual(classify(item('gonoise.com', 'NoiseFit Halo 3 Smartwatch', { type: 'Smart Watches' })), { category: 'smartwatch' });
  assert.deepStrictEqual(classify(item('kurlon.com', 'Pure Coir Mattress')), { category: 'mattress' });
  assert.deepStrictEqual(classify(item('boldfit.com', 'Butterfly 5mm Yoga Mat - Black')), { category: 'yoga-mat' });
  // no matching category: not stored
  assert.strictEqual(classify(item('purenutrition.in', 'Hibiscus Powder 100g')).skip, 'no matching category');
  assert.strictEqual(classify(item('boldfit.com', 'Running Jacket - Olive', { type: 'Jackets' })).skip, 'no matching category');
  assert.strictEqual(classify(item('gonoise.com', 'Noise Buds VS102', { type: 'Wireless Earbuds' })).skip, 'no matching category');
  // a sleep rule does not fire for a supplement store
  assert.strictEqual(classify(item('purenutrition.in', 'Mattress Spray')).skip, 'no matching category');
});

test('content rules and non-products are dropped', () => {
  const skip = (d, t, o) => classify(item(d, t, o)).skip;
  assert.strictEqual(skip('purenutrition.in', 'Kids’ Multivita Gummies with Omega-3 & DHA'), 'content rules');
  assert.strictEqual(skip('purenutrition.in', 'Naturals SlimVaid 90 Tablets | Garcinia'), 'content rules');
  assert.strictEqual(skip('purenutrition.in', 'Keto Fatmelt 1000mg - 60 Capsules'), 'content rules');
  assert.strictEqual(skip('purenutrition.in', 'Veg Prenatal Multivitamin + DHA'), 'content rules');
  assert.strictEqual(skip('purenutrition.in', 'Shilajit Gold with Ashwagandha'), 'content rules');
  assert.strictEqual(skip('gonoise.com', 'Noise Jr. Sidekick Smartwatch for kids'), 'content rules');
  assert.strictEqual(skip('purenutrition.in', 'Strength Combo: Creatine + Whey Protein Blend'), 'not a standalone product');
  assert.strictEqual(skip('gonoise.com', 'NoiseFit Twist Go Smart Watch - REF'), 'not a standalone product');
  assert.strictEqual(skip('gonoise.com', 'Noise 18 MM Metal Strap for Diva Smartwatch'), 'accessory');
  assert.strictEqual(skip('kurlon.com', 'Mattress Cover Sheet'), 'accessory');
  assert.strictEqual(skip('kurlon.com', 'Pure Coir Mattress', { images: [] }), 'no image');
});

test('one listing per watch model: in stock first, then cheapest', () => {
  const items = [
    item('gonoise.com', 'NoiseFit Halo 3 Smartwatch - Blue Tokai', { variants: [variant('Black', 2999, false)] }),
    item('gonoise.com', 'NoiseFit Halo 3 Smartwatch', { variants: [variant('Black', 3499)] }),
    item('gonoise.com', 'NoiseFit Halo 3 Smartwatch - Black', { variants: [variant('Black', 3299)] }),
    item('gonoise.com', 'Noise ColorFit Pulse 4 Smart Watch', { variants: [variant('Black', 2499)] }),
  ];
  const { selected, skipped } = selectProducts(items);
  assert.deepStrictEqual(selected.map((s) => s.item.price).sort(), [2499, 3299]);
  assert.strictEqual(skipped['duplicate listing'], 2);
});

test('importStore: dry run writes nothing; commit creates published products, re-run updates', async () => {
  await Category.create({ name: 'Mattress', slug: 'mattress' });
  await Category.create({ name: 'Pillow', slug: 'pillow' });
  await Store.create({ name: 'Kurlon', slug: 'kurlon', domain: 'kurlon.com', cuelinks: { campaignId: 7, accessStatus: 'open' } });
  const feed = [
    raw('Pure Coir Mattress', { variants: [variant('Single / 4 / 72X30', 7385, true, 9000), variant('Queen / 4 / 78X60', 14000)] }),
    raw('Hosta Pillow', { variants: [variant('24X16', 944)] }),
    raw('Bed Sheet Set', { variants: [variant('Default Title', 500)] }),
  ];

  const dry = await importStore('kurlon.com', { items: feed, throttleMs: 0 });
  assert.strictEqual(dry.selected, 2);
  assert.strictEqual(dry.created, 2);
  assert.strictEqual(await Product.countDocuments(), 0);

  const r = await importStore('kurlon.com', { items: feed, commit: true, throttleMs: 0 });
  assert.deepStrictEqual([r.created, r.updated, r.failed], [2, 0, 0]);
  const mattress = await Product.findOne({ title: /Mattress/ });
  assert.strictEqual(mattress.status, 'published');
  assert.strictEqual(mattress.brand, 'Kurlon');
  assert.strictEqual(mattress.slug, 'kurlon-pure-coir-mattress-single-4-72x30');
  assert.deepStrictEqual(mattress.tags, ['feed', 'feed:kurlon.com']);
  assert.strictEqual(mattress.lowestPrice, 7385);
  const offer = await Offer.findOne({ productId: mattress._id });
  assert.strictEqual(offer.source, 'feed');
  assert.strictEqual(offer.status, 'active');
  assert.strictEqual(offer.mrp, 9000);
  assert.strictEqual(await Product.countDocuments({ title: /Sheet/ }), 0); // never stored

  // price drops in the feed: same product updated, nothing duplicated
  feed[0].variants[0].price = '6999';
  const again = await importStore('kurlon.com', { items: feed, commit: true, throttleMs: 0 });
  assert.deepStrictEqual([again.created, again.updated], [0, 2]);
  assert.strictEqual(await Product.countDocuments(), 2);
  assert.strictEqual((await Product.findById(mattress._id)).lowestPrice, 6999);
});

test('importStore: unknown store is an error', async () => {
  await assert.rejects(importStore('nope.com', { items: [] }), /No store with domain nope\.com/);
});

// ---- T9.8: classifier follows the category tree ----
const { RULES, TIER1_TYPES, leadText } = require('../services/feeds/classify');
const { TREE } = require('../seed/categoryTree');

test('every classifier rule points at a Tier 1 type slug of the tree', () => {
  const tier2 = new Set(TREE.filter((g) => g.tier === 2).flatMap((g) => [g.slug, ...g.types.map((t) => t.slug)]));
  const groups = new Set(TREE.map((g) => g.slug));
  for (const r of RULES) {
    assert.ok(TIER1_TYPES.has(r.category), r.category);
    assert.ok(!groups.has(r.category) && !tier2.has(r.category), r.category);
  }
});

test('new tree types: nutrients by leading ingredient, gear by keyword; v1 mappings unchanged', () => {
  const cat = (d, t, o) => classify(item(d, t, o)).category;
  assert.strictEqual(cat('purenutrition.in', 'Magnesium Glycinate 550mg - 120 Tablets'), 'magnesium');
  assert.strictEqual(cat('purenutrition.in', 'Calcium Magnesium Zinc with Vitamin D3, Vitamin K2 - 120 Veg Tablets'), 'calcium');
  assert.strictEqual(cat('purenutrition.in', 'Chelated Magnesium Complex Elemental Magnesium - 440mg'), 'magnesium');
  assert.strictEqual(cat('swisse.co.in', 'Swisse Vitamin D'), 'vitamin-d3');
  assert.strictEqual(cat('purenutrition.in', 'Micronised Creatine Monohydrate Powder - Unflavored | 250g'), 'creatine');
  assert.strictEqual(cat('purenutrition.in', 'Pure Beta Alanine Powder 200g | Pre-Workout Supplement'), 'beta-alanine');
  assert.strictEqual(cat('boldfit.com', 'BoldGun Turbo Massage Gun', { type: 'Massager' }), 'massage-gun');
  assert.strictEqual(cat('boldfit.com', 'Heavy Resistance Band Blue (60-75 kg)'), 'resistance-bands');
  assert.strictEqual(cat('sleepycat.in', 'Memory Foam Mattress Topper'), 'mattress-topper');
  assert.strictEqual(cat('kurlon.com', 'Waterproof Mattress Protector'), 'mattress-protector');
  // passing mentions don't count: "+ Zinc" doesn't make it a zinc product
  assert.strictEqual(cat('purenutrition.in', 'Vitamin C with Amla Extract + Zinc - 60 Tablets'), 'vitamin-c');
  assert.strictEqual(classify(item('purenutrition.in', 'Biotin Shampoo with Provitamin B5 | 250ml')).skip, 'not a supplement');
  assert.strictEqual(classify(item('steadfastnutrition.in', 'Electrolytes Fridge Magnet')).skip, 'not a supplement');
  // v1 rules still win
  assert.strictEqual(cat('purenutrition.in', 'Whey Protein Isolate - 1kg'), 'protein');
  assert.strictEqual(cat('neuherbs.com', 'Neuherbs Multivitamin with Zinc'), 'multivitamin');
  assert.strictEqual(leadText({ title: 'Pure Nutrition Organic Moringa 1200mg', vendor: 'Pure Nutrition' }), 'moringa 1200mg');
});

test('no Tier 2 product is selected', () => {
  const items = [
    ['purenutrition.in', 'Spirulina Tablets for Weight Management'],
    ['purenutrition.in', 'Kids Calcium Gummies'],
    ['purenutrition.in', 'Prenatal Iron with Folic Acid'],
    ['purenutrition.in', 'Ashwagandha Stamina Blend'],
    ['purenutrition.in', 'Thyroid Support Selenium'],
    ['purenutrition.in', 'Garcinia Cambogia 500mg'],
    ['purenutrition.in', 'Magnesium Glycinate 550mg - 120 Tablets'],
  ].map(([d, t]) => item(d, t));
  const { selected, skipped } = selectProducts(items);
  assert.deepStrictEqual(selected.map((s) => s.category), ['magnesium']);
  assert.strictEqual(skipped['content rules'], 6);
});

test('importStore: a product of a new tree type is created once that type exists', async () => {
  await Store.create({ name: 'Pure Nutrition', slug: 'pure-nutrition', domain: 'purenutrition.in', cuelinks: { campaignId: 9, accessStatus: 'open' } });
  await Category.create({ name: 'Magnesium', slug: 'magnesium' });
  const r = await importStore('purenutrition.in', { commit: true, throttleMs: 0, items: [raw('Magnesium Glycinate 550mg - 120 Tablets')] });
  assert.strictEqual(r.failed, 0, JSON.stringify(r.errors));
  const p = await Product.findOne({}).populate('categoryId').lean();
  assert.strictEqual(p.categoryId.slug, 'magnesium');
});

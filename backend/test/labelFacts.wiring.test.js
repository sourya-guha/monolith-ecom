// T10.1 wiring: import and refresh extract label facts in memory; the store text is never stored.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const cuelinks = require('../services/cuelinks');
const { importStore } = require('../services/feeds/importFeed');
const { refreshPrices } = require('../services/feeds/refresh');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { fixtures } = require('./fixtures/protein/synthetic.json');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);
beforeEach(() => {
  cuelinks.convertLink = async (u) => ({ trackingUrl: `https://linksredirect.com/?cid=1&url=${encodeURIComponent(u)}`, affiliated: true });
});

const DOMAIN = 'purenutrition.in';
const html = fixtures[0].html; // synthetic whey label with a nutrition table
const feedItem = (body) => ({
  id: 101, title: 'Whey Protein Concentrate 1kg', handle: 'whey-protein-concentrate-1kg',
  vendor: 'Pure Nutrition', product_type: 'Protein', tags: [], images: [{ src: '//cdn/x.jpg' }],
  variants: [{ id: 201, title: 'Default Title', price: '1999', available: true, compare_at_price: null }],
  body_html: body,
});

async function setup() {
  await Category.create({ name: 'Protein Powder', slug: 'protein' });
  await Store.create({ name: 'Pure Nutrition', slug: 'pure-nutrition', domain: DOMAIN, cuelinks: { campaignId: 9, accessStatus: 'open' } });
}

test('import saves label facts and a hash, never the store text', async () => {
  await setup();
  const r = await importStore(DOMAIN, { commit: true, throttleMs: 0, items: [feedItem(html)] });
  assert.strictEqual(r.created, 1, JSON.stringify(r.errors));
  const p = await Product.findOne({}).lean();
  assert.strictEqual(p.specs.proteinPerServingG, 25);
  assert.strictEqual(p.factSources.proteinPerServingG.level, 'L');
  assert.match(p.sourceHash, /^[0-9a-f]{40}$/);
  const stored = JSON.stringify(p);
  assert.ok(!stored.includes('Fuel your gains'), 'marketing text must not be stored');
  assert.ok(!stored.includes('Nutrition Information'), 'label HTML must not be stored');
});

test('refresh re-extracts only when the store text changes', async () => {
  await setup();
  await importStore(DOMAIN, { commit: true, throttleMs: 0, items: [feedItem(html)] });
  const same = await refreshPrices({ stores: [DOMAIN], fetcher: async () => [feedItem(html)], retryDelayMs: 0 });
  assert.strictEqual(same.summary.factsUpdated, 0);

  const changed = html.replace('<td>25</td>', '<td>24</td>');
  const r = await refreshPrices({ stores: [DOMAIN], fetcher: async () => [feedItem(changed)], retryDelayMs: 0 });
  assert.strictEqual(r.summary.factsUpdated, 1);
  const p = await Product.findOne({}).lean();
  // A different label value for an already-saved fact goes to review, not over the old value.
  assert.strictEqual(p.specs.proteinPerServingG, 25);
  assert.ok(!JSON.stringify(p).includes('Fuel your gains'));
});

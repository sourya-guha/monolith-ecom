// T8.3: W7 price refresh. Feed fixtures only; no network, no Cuelinks.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const cuelinks = require('../services/cuelinks');
const { refreshPrices, parseStoreUrl } = require('../services/feeds/refresh');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);
beforeEach(() => {
  const boom = async () => { throw new Error('refresh must never call Cuelinks'); };
  for (const k of ['convertLink', 'listCampaigns', 'ping', 'listTransactions', 'requestAccess']) cuelinks[k] = boom;
});

const variant = (id, price, available = true, compare = null) => ({ id, title: `v${id}`, price: String(price), available, compare_at_price: compare });
const feedProduct = (handle, variants) => ({ id: handle.length, handle, title: handle, variants });

async function fx() {
  const cat = await Category.create({ name: 'Mattress', slug: 'mattress' });
  const store = await Store.create({ name: 'K', slug: 'k', domain: 'k.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const store2 = await Store.create({ name: 'S', slug: 's', domain: 's.com', cuelinks: { campaignId: 2, accessStatus: 'open' } });
  const mk = async (slug, storeUrl, price, extra = {}, st = store) => {
    const p = await Product.create({ title: slug, slug, categoryId: cat._id, status: 'published' });
    const o = await Offer.create({
      productId: p._id, storeId: st._id, storeUrl, price, mrp: price, inStock: true, affiliated: true,
      affiliateUrl: 'https://linksredirect.com/x', status: 'active', source: 'feed', lastCheckedAt: new Date(Date.now() - 86400000), ...extra,
    });
    return { p, o };
  };
  return { store, store2, mk };
}

const run = (feeds, opts = {}) => refreshPrices({
  stores: opts.stores || ['k.com'], retryDelayMs: 0,
  fetcher: async (domain) => {
    const f = feeds[domain];
    if (typeof f === 'function') return f();
    if (f instanceof Error) throw f;
    return f;
  },
});

test('parseStoreUrl: handle and variant', () => {
  assert.deepStrictEqual(parseStoreUrl('https://www.k.com/products/Pure-Coir?variant=42'), { handle: 'pure-coir', variantId: '42' });
  assert.deepStrictEqual(parseStoreUrl('https://www.k.com/collections/x/products/a'), { handle: 'a', variantId: null });
  assert.strictEqual(parseStoreUrl('https://www.k.com/pages/a'), null);
});

test('unchanged -> no history row, lastCheckedAt updated; changed price -> 1 row, lowestPrice recomputed', async () => {
  const { mk } = await fx();
  const { p, o } = await mk('a', 'https://www.k.com/products/a?variant=11', 1000);
  await mk('b', 'https://www.k.com/products/b', 500);
  const feed = { 'k.com': [feedProduct('a', [variant(10, 1500), variant(11, 1000)]), feedProduct('b', [variant(20, 500)])] };

  let r = await run(feed);
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(r.summary.offersChecked, 2);
  assert.strictEqual(r.summary.priceChanges, 0);
  assert.strictEqual(await PriceHistory.countDocuments(), 0);
  assert.ok((await Offer.findById(o._id)).lastCheckedAt > new Date(Date.now() - 60000));

  feed['k.com'][0].variants[1].price = '900';
  feed['k.com'][0].variants[1].compare_at_price = '1200';
  r = await run(feed);
  assert.strictEqual(r.summary.priceChanges, 1);
  const back = await Offer.findById(o._id);
  assert.deepStrictEqual([back.price, back.mrp], [900, 1200]);
  const rows = await PriceHistory.find().lean();
  assert.strictEqual(rows.length, 1);
  assert.deepStrictEqual([rows[0].price, rows[0].inStock, String(rows[0].storeId)], [900, true, String(back.storeId)]);
  assert.strictEqual((await Product.findById(p._id)).lowestPrice, 900);
  assert.deepStrictEqual(r.touched, [String(p._id)]);
});

test('stock flip -> 1 row with inStock false; product drops out of lowestPrice', async () => {
  const { mk } = await fx();
  const { p } = await mk('a', 'https://www.k.com/products/a', 1000);
  const r = await run({ 'k.com': [feedProduct('a', [variant(1, 1000, false)])] });
  assert.strictEqual(r.summary.stockChanges, 1);
  const row = await PriceHistory.findOne().lean();
  assert.strictEqual(row.inStock, false);
  assert.strictEqual((await Product.findById(p._id)).lowestPrice, null);
});

test('> 70% jump -> pendingPrice, old price kept, no history; a sane price later clears it', async () => {
  const { mk } = await fx();
  const { o } = await mk('a', 'https://www.k.com/products/a', 1000);
  let r = await run({ 'k.com': [feedProduct('a', [variant(1, 1800)])] });
  assert.strictEqual(r.summary.anomalies, 1);
  let back = await Offer.findById(o._id);
  assert.strictEqual(back.price, 1000);
  assert.strictEqual(back.pendingPrice.price, 1800);
  assert.strictEqual(await PriceHistory.countDocuments(), 0);

  // exactly 70% is still applied
  r = await run({ 'k.com': [feedProduct('a', [variant(1, 1700)])] });
  assert.strictEqual(r.summary.anomalies, 0);
  back = await Offer.findById(o._id);
  assert.strictEqual(back.price, 1700);
  assert.strictEqual(back.pendingPrice, null);
});

test('missing x3 -> inactive gone; reappearing -> reactivated; stale -> active', async () => {
  const { mk } = await fx();
  const { p, o } = await mk('a', 'https://www.k.com/products/a?variant=5', 1000);
  const { o: stale } = await mk('b', 'https://www.k.com/products/b', 200, { status: 'stale' });
  const without = { 'k.com': [feedProduct('a', [variant(6, 1000)]), feedProduct('b', [variant(9, 200)])] }; // variant 5 gone: no re-pick
  for (let i = 1; i <= 2; i++) {
    const r = await run(without);
    assert.strictEqual(r.summary.missing, 1);
    assert.strictEqual(r.summary.gone, 0);
    assert.strictEqual((await Offer.findById(o._id)).status, 'active');
  }
  assert.strictEqual((await Offer.findById(stale._id)).status, 'active', 'stale offer found again: active');
  let r = await run(without);
  assert.strictEqual(r.summary.gone, 1);
  let back = await Offer.findById(o._id);
  assert.deepStrictEqual([back.status, back.inactiveReason, back.missingCount, back.price], ['inactive', 'gone', 3, 1000]);
  assert.strictEqual((await Product.findById(p._id)).lowestPrice, null);

  r = await run({ 'k.com': [feedProduct('a', [variant(5, 950)])] });
  assert.strictEqual(r.summary.reactivated, 1);
  back = await Offer.findById(o._id);
  assert.deepStrictEqual([back.status, back.inactiveReason, back.missingCount, back.price], ['active', null, 0, 950]);
  assert.strictEqual((await Product.findById(p._id)).lowestPrice, 950);
});

test('store failure: retried once, then skipped; offers untouched; other stores still update', async () => {
  const { mk, store2 } = await fx();
  const { o } = await mk('a', 'https://www.k.com/products/a', 1000);
  const { o: o2 } = await mk('z', 'https://www.s.com/products/z', 300, {}, store2);
  const before = (await Offer.findById(o._id)).lastCheckedAt;
  let calls = 0;
  const r = await run({
    'k.com': () => { calls++; throw new Error('HTTP 403'); },
    's.com': [feedProduct('z', [variant(1, 280)])],
  }, { stores: ['k.com', 's.com'] });
  assert.strictEqual(calls, 2);
  assert.strictEqual(r.status, 'partial');
  assert.deepStrictEqual([r.summary.stores, r.summary.storesFailed], [2, 1]);
  assert.deepStrictEqual(r.errors, [{ scope: 'k.com', message: 'HTTP 403' }]);
  const back = await Offer.findById(o._id);
  assert.strictEqual(+back.lastCheckedAt, +before);
  assert.strictEqual(back.missingCount, 0);
  assert.strictEqual((await Offer.findById(o2._id)).price, 280);
});

test('retry succeeds on the second attempt', async () => {
  const { mk } = await fx();
  await mk('a', 'https://www.k.com/products/a', 1000);
  let calls = 0;
  const r = await run({ 'k.com': () => { calls++; if (calls === 1) throw new Error('timeout'); return [feedProduct('a', [variant(1, 990)])]; } });
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(r.summary.priceChanges, 1);
});

test('partial fetch (a later page fails) counts as failed: nothing marked missing', async () => {
  const { mk } = await fx();
  const { o } = await mk('a', 'https://www.k.com/products/a', 1000);
  const shopify = require('../services/feeds/shopify');
  const realFetch = global.fetch;
  const delay = shopify._opts.delayMs;
  shopify._opts.delayMs = 0;
  let page = 0;
  global.fetch = async () => {
    page++;
    if (page % 2 === 0) return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, json: async () => ({ products: Array.from({ length: 250 }, (_, i) => feedProduct(`x${i}`, [variant(i, 1)])) }) };
  };
  try {
    const r = await refreshPrices({ stores: ['k.com'], retryDelayMs: 0 });
    assert.strictEqual(r.status, 'failed');
    assert.match(r.errors[0].message, /page 2: HTTP 500/);
    const back = await Offer.findById(o._id);
    assert.strictEqual(back.missingCount, 0);
    assert.strictEqual(back.status, 'active');
  } finally {
    global.fetch = realFetch;
    shopify._opts.delayMs = delay;
  }
});

test('never creates products or offers', async () => {
  const { mk } = await fx();
  await mk('a', 'https://www.k.com/products/a', 1000);
  await run({ 'k.com': [feedProduct('a', [variant(1, 1000)]), feedProduct('new-thing', [variant(2, 50)])] });
  assert.strictEqual(await Product.countDocuments(), 1);
  assert.strictEqual(await Offer.countDocuments(), 1);
});

test('reactivation respects the store: not linkable -> stays inactive (store)', async () => {
  const { mk, store } = await fx();
  const { o } = await mk('a', 'https://www.k.com/products/a', 1000, { status: 'inactive', inactiveReason: 'gone', missingCount: 3 });
  store.active = false; await store.save();
  const r = await run({ 'k.com': [feedProduct('a', [variant(1, 1000)])] });
  assert.strictEqual(r.summary.reactivated, 0);
  const back = await Offer.findById(o._id);
  assert.deepStrictEqual([back.status, back.inactiveReason], ['inactive', 'store']);
});

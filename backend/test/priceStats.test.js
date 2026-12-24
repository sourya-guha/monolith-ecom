// T8.6 / T8.7: price graph data (FR-36) and honest badges (FR-37).
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const request = require('supertest');
const db = require('./helpers/db');
const app = require('../server');
const { priceStats } = require('../services/priceStats');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');

const DAY = 24 * 3600 * 1000;
const NOW = new Date('2027-06-01T12:00:00Z');
const ago = (d) => new Date(+NOW - d * DAY);
const oid = () => new mongoose.Types.ObjectId();

// One offer with rows at [daysAgo, price, inStock?]; current state = the last row unless given.
function one(rows, current) {
  const o = { _id: oid(), storeId: oid() };
  const last = rows[rows.length - 1];
  Object.assign(o, { price: last[1], inStock: last[2] !== false }, current || {});
  return { offer: o, rows: rows.map(([d, price, inStock]) => ({ offerId: o._id, price, inStock: inStock !== false, at: ago(d) })) };
}
const stats = (rows, offers, range) => priceStats({ rows, offers, now: NOW, range });

test('ranges: 120 days of history offers 1M, 3M, 6M and All; default 6M', () => {
  const { offer, rows } = one([[120, 1000], [60, 900], [10, 950]]);
  const s = stats(rows, [offer]);
  assert.deepStrictEqual(s.ranges, ['1m', '3m', '6m', 'all']);
  assert.strictEqual(s.range, '6m');
  assert.strictEqual(s.showChart, true);
  assert.strictEqual(s.daysTracked, 120);
  // 1M: carry-in point at the range start, then the change at day 10, then "now"
  const m = stats(rows, [offer], '1m');
  assert.deepStrictEqual(m.points.map((p) => p.price), [900, 950, 950]);
  assert.strictEqual(+new Date(m.points[0].at), +ago(30));
  assert.ok(m.points[m.points.length - 1].now, 'line runs to today');
  assert.deepStrictEqual([m.min, m.current], [900, 950]);
  const all = stats(rows, [offer], 'all');
  assert.strictEqual(all.min, 900);
  assert.ok(all.avg > 900 && all.avg < 1000);
});

test('short history: 3 days -> no chart (Tracking since), only 1M/All', () => {
  const { offer, rows } = one([[3, 500]]);
  const s = stats(rows, [offer]);
  assert.strictEqual(s.showChart, false);
  assert.strictEqual(+s.since, +ago(3));
  assert.deepStrictEqual(s.ranges, ['1m', 'all']);
  assert.strictEqual(s.range, 'all');
  assert.strictEqual(stats([], []).since, null);
});

test('lowest line uses in-stock offers only; out-of-stock points are kept for shading', () => {
  const a = one([[40, 1000], [20, 800, false], [5, 800, true]]);
  const b = one([[40, 1100]]);
  const s = stats([...a.rows, ...b.rows], [a.offer, b.offer], '1m');
  assert.ok(s.points.some((p) => p.inStock === false));
  assert.strictEqual(s.min, 800);
  assert.strictEqual(s.current, 800);
  assert.strictEqual(new Set(s.points.map((p) => String(p.storeId))).size, 2);
});

// ---- FR-37 badges ----
test('Lowest in 90 days: 89 days of history -> no badge; 90+ days at the minimum -> badge', () => {
  let x = one([[89, 1000], [30, 900], [1, 800]]);
  assert.strictEqual(stats(x.rows, [x.offer]).lowest90d, false);
  x = one([[95, 1000], [30, 900], [1, 800]]);
  assert.strictEqual(stats(x.rows, [x.offer]).lowest90d, true);
  x = one([[95, 1000], [30, 700], [1, 800]]); // was lower 30 days ago
  assert.strictEqual(stats(x.rows, [x.offer]).lowest90d, false);
});

test('below the 30-day average: 4% -> no badge; 6% with 30+ days -> badge; < 30 days -> no badge', () => {
  // 1000 for the whole month, today 960 / 940: the daily average includes today
  let x = one([[40, 1000], [0, 960]]);
  let s = stats(x.rows, [x.offer]);
  assert.strictEqual(s.belowAvg30dPct, null);
  x = one([[40, 1000], [0, 940]]);
  s = stats(x.rows, [x.offer]);
  assert.ok(s.belowAvg30dPct >= 5 && s.belowAvg30dPct < 6, String(s.belowAvg30dPct));
  assert.strictEqual(s.belowAvg30dAmount, 58); // avg (29 x 1000 + 940) / 30 = 998 -> 998 - 940
  x = one([[20, 1000], [0, 900]]);
  assert.strictEqual(stats(x.rows, [x.offer]).belowAvg30dPct, null);
});

test('no badge when nothing is in stock; badge fields never mention MRP', () => {
  const x = one([[100, 1000], [1, 500, false]]);
  const s = stats(x.rows, [x.offer]);
  assert.deepStrictEqual([s.lowest90d, s.belowAvg30dPct], [false, null]);
  assert.ok(!Object.keys(s).some((k) => /mrp/i.test(k)));
});

// ---- API ----
before(db.setup);
after(db.teardown);
beforeEach(db.clear);

test('history API: range param, stores, storeId filled for old rows, inactive offers left out', async () => {
  const cat = await Category.create({ name: 'P', slug: 'p' });
  const store = await Store.create({ name: 'Store K', slug: 'k', domain: 'k.com' });
  const p = await Product.create({ title: 'W', slug: 'w', categoryId: cat._id, status: 'published' });
  const o = await Offer.create({ productId: p._id, storeId: store._id, storeUrl: 'https://k.com/products/w', price: 900, status: 'active' });
  const dead = await Offer.create({ productId: p._id, storeId: oid(), storeUrl: 'https://z.com/products/w', price: 10, status: 'inactive' });
  const d = (n) => new Date(Date.now() - n * DAY);
  await PriceHistory.create([
    { offerId: o._id, productId: p._id, price: 1000, at: d(120) }, // pre-v2 row: no storeId
    { offerId: o._id, productId: p._id, storeId: store._id, price: 900, at: d(10) },
    { offerId: dead._id, productId: p._id, price: 10, at: d(50) },
  ]);
  let r = await request(app).get('/api/public/products/w/price-history');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.range, '6m');
  assert.deepStrictEqual(r.body.ranges, ['1m', '3m', '6m', 'all']);
  assert.deepStrictEqual(r.body.stores, [{ id: String(store._id), name: 'Store K' }]);
  assert.ok(r.body.points.every((pt) => pt.storeId === String(store._id)));
  assert.ok(!r.body.points.some((pt) => pt.price === 10));
  assert.strictEqual(r.body.min, 900);
  r = await request(app).get('/api/public/products/w/price-history?range=1m');
  assert.strictEqual(r.body.range, '1m');
  assert.deepStrictEqual(r.body.points.map((pt) => pt.price), [1000, 900, 900]);
});

test('cards carry priceBadge only when a badge applies', async () => {
  const cat = await Category.create({ name: 'P', slug: 'p' });
  const store = await Store.create({ name: 'K', slug: 'k', domain: 'k.com' });
  const d = (n) => new Date(Date.now() - n * DAY);
  const mk = async (slug, rows) => {
    const last = rows[rows.length - 1];
    const p = await Product.create({ title: slug, slug, categoryId: cat._id, status: 'published', lowestPrice: last[1] });
    const o = await Offer.create({ productId: p._id, storeId: store._id, storeUrl: `https://k.com/products/${slug}`, price: last[1], status: 'active' });
    await Product.updateOne({ _id: p._id }, { lowestOfferId: o._id });
    await PriceHistory.create(rows.map(([n, price]) => ({ offerId: o._id, productId: p._id, storeId: store._id, price, at: d(n) })));
  };
  await mk('old-low', [[100, 1000], [1, 800]]); // 100 days, at its 90-day low, 20% under the month average
  await mk('new-one', [[3, 500]]);
  const r = await request(app).get('/api/public/products');
  assert.strictEqual(r.status, 200);
  const by = Object.fromEntries(r.body.items.map((c) => [c.slug, c.priceBadge]));
  assert.strictEqual(by['old-low'].lowest90d, true);
  assert.ok(by['old-low'].belowAvg30dPct >= 5);
  assert.strictEqual(by['new-one'], null);
});

test('PriceBadge text never mentions MRP or "% off"', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../frontend/app/components/PriceBadge.tsx'), 'utf8');
  const strings = src.split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*\*)/.test(l)).join('\n');
  assert.ok(!/mrp|% ?off/i.test(strings));
  assert.match(src, /Lowest in 90 days/);
  assert.match(src, /less than last month/);
});

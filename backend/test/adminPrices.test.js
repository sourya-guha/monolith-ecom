// T8.5: admin run report, Run now, price anomalies, db size.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const db = require('./helpers/db');
const { authed } = require('./helpers/auth');
const app = require('../server');
const jobs = require('../controllers/admin/jobs.controller');
const { startPriceRefresh } = require('../cron/jobs/priceRefresh');
const JobRun = require('../models/JobRun');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

const api = (m, p, body) => authed(request(app)[m](`/api/admin${p}`).send(body));

test('401 without a token', async () => {
  for (const [m, p] of [['get', '/jobs/priceRefresh/runs'], ['post', '/jobs/priceRefresh/run'], ['get', '/price-anomalies'], ['post', '/price-anomalies/x'], ['get', '/system/db-size']]) {
    assert.strictEqual((await request(app)[m](`/api/admin${p}`)).status, 401, p);
  }
});

test('Run now: 202 then 409 while running; runs listed newest first; unknown job 404', async () => {
  await Store.create({ name: 'K', slug: 'k', domain: 'k.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  let release;
  const real = jobs._runnable.priceRefresh;
  jobs._runnable.priceRefresh = () => startPriceRefresh({
    trigger: 'admin', stores: ['k.com'], retryDelayMs: 0,
    fetcher: () => new Promise((r) => { release = () => r([]); }),
  });
  try {
    const first = await api('post', '/jobs/priceRefresh/run');
    assert.strictEqual(first.status, 202);
    assert.ok(first.body.runId);
    const second = await api('post', '/jobs/priceRefresh/run');
    assert.strictEqual(second.status, 409);
    for (let i = 0; !release && i < 5000; i++) await new Promise((r) => setTimeout(r, 1));
    assert.ok(release, "fetcher was called");
    release();
    for (let i = 0; i < 500 && (await JobRun.findById(first.body.runId)).status === "running"; i++) await new Promise((r) => setTimeout(r, 10));
    const runs = await api('get', '/jobs/priceRefresh/runs?limit=30');
    assert.strictEqual(runs.status, 200);
    assert.strictEqual(runs.body.runs.length, 1);
    assert.strictEqual(runs.body.runs[0].trigger, 'admin');
    assert.strictEqual(runs.body.runs[0].status, 'ok');
  } finally { jobs._runnable.priceRefresh = real; }
  assert.strictEqual((await api('post', '/jobs/nope/run')).status, 404);
});

test('db size', async () => {
  const r = await api('get', '/system/db-size');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.limitMB, 512);
  assert.strictEqual(typeof r.body.totalMB, 'number');
});

async function anomaly() {
  const cat = await Category.create({ name: 'M', slug: 'm' });
  const store = await Store.create({ name: 'K', slug: 'k', domain: 'k.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const p = await Product.create({ title: 'Mat', slug: 'mat', categoryId: cat._id, status: 'published' });
  const o = await Offer.create({
    productId: p._id, storeId: store._id, storeUrl: 'https://www.k.com/products/mat', price: 1000, mrp: 1200,
    affiliated: true, status: 'active', source: 'feed', pendingPrice: { price: 2500, mrp: 3000, inStock: true, seenAt: new Date() },
  });
  return { p, o };
}

test('anomaly queue: list, approve applies the price and writes one PriceHistory row', async () => {
  const { p, o } = await anomaly();
  const list = await api('get', '/price-anomalies');
  assert.strictEqual(list.status, 200);
  assert.strictEqual(list.body.items.length, 1);
  const it = list.body.items[0];
  assert.deepStrictEqual([it.price, it.pendingPrice.price, it.changePct, it.product.slug, it.store.name], [1000, 2500, 150, 'mat', 'K']);
  assert.strictEqual(it.storeUrl, 'https://www.k.com/products/mat');

  const r = await api('post', `/price-anomalies/${o._id}`, { action: 'approve' });
  assert.strictEqual(r.status, 200);
  const back = await Offer.findById(o._id);
  assert.deepStrictEqual([back.price, back.mrp, back.pendingPrice], [2500, 3000, null]);
  assert.strictEqual(await PriceHistory.countDocuments(), 1);
  assert.strictEqual((await PriceHistory.findOne()).price, 2500);
  assert.strictEqual((await Product.findById(p._id)).lowestPrice, 2500);
  assert.strictEqual((await api('get', '/price-anomalies')).body.items.length, 0);
  assert.strictEqual((await api('post', `/price-anomalies/${o._id}`, { action: 'approve' })).status, 409);
});

test('anomaly reject keeps the old price, no history; validation', async () => {
  const { o } = await anomaly();
  assert.strictEqual((await api('post', `/price-anomalies/${o._id}`, { action: 'maybe' })).status, 400);
  assert.strictEqual((await api('post', '/price-anomalies/000000000000000000000000', { action: 'reject' })).status, 404);
  const r = await api('post', `/price-anomalies/${o._id}`, { action: 'reject' });
  assert.strictEqual(r.status, 200);
  const back = await Offer.findById(o._id);
  assert.deepStrictEqual([back.price, back.pendingPrice], [1000, null]);
  assert.strictEqual(await PriceHistory.countDocuments(), 0);
});

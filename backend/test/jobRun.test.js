// T8.1: v2 model fields (FR-31 to FR-33) and the JobRun run log.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');
const JobRun = require('../models/JobRun');

const oid = () => new mongoose.Types.ObjectId();

before(async () => {
  await db.setup();
  await JobRun.syncIndexes();
});
after(db.teardown);

test('JobRun saves and has a 180-day TTL index', async () => {
  const run = await JobRun.create({ job: 'priceRefresh', trigger: 'admin', summary: { stores: 2 }, errorLog: [{ scope: 'a.com', message: 'HTTP 403' }] });
  const back = await JobRun.findById(run._id).lean();
  assert.strictEqual(back.status, 'running');
  assert.strictEqual(back.summary.stores, 2);
  assert.strictEqual(back.errorLog[0].scope, 'a.com');
  const idx = await JobRun.collection.indexes();
  const ttl = idx.find((i) => i.expireAfterSeconds != null);
  assert.ok(ttl, 'TTL index exists');
  assert.strictEqual(ttl.expireAfterSeconds, 180 * 24 * 3600);
  assert.ok(idx.some((i) => i.name === 'job_1_startedAt_-1'));
});

test('Offer v2 defaults: missingCount 0, pendingPrice null, reason gone allowed', async () => {
  const o = await Offer.create({ productId: oid(), storeId: oid(), storeUrl: 'https://a.com/products/x', price: 100 });
  assert.strictEqual(o.missingCount, 0);
  assert.strictEqual(o.pendingPrice, null);
  o.status = 'inactive'; o.inactiveReason = 'gone';
  o.pendingPrice = { price: 900, mrp: 1000, inStock: true, seenAt: new Date() };
  await o.save();
  const back = await Offer.findById(o._id).lean();
  assert.strictEqual(back.inactiveReason, 'gone');
  assert.strictEqual(back.pendingPrice.price, 900);
});

test('PriceHistory v2: storeId and inStock (default true)', async () => {
  const storeId = oid();
  const h = await PriceHistory.create({ offerId: oid(), productId: oid(), storeId, price: 10 });
  assert.strictEqual(h.inStock, true);
  assert.strictEqual(String(h.storeId), String(storeId));
});

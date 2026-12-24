// T8.4: price refresh job: one JobRun per run, lock / in-progress guard, dbSizeMB.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const { startPriceRefresh, priceRefresh } = require('../cron/jobs/priceRefresh');
const JobRun = require('../models/JobRun');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

async function fx() {
  const cat = await Category.create({ name: 'M', slug: 'm' });
  const store = await Store.create({ name: 'K', slug: 'k', domain: 'k.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const p = await Product.create({ title: 'a', slug: 'a', categoryId: cat._id, status: 'published' });
  await Offer.create({ productId: p._id, storeId: store._id, storeUrl: 'https://www.k.com/products/a', price: 100, affiliated: true, status: 'active', source: 'feed' });
}
const feed = async () => [{ id: 1, handle: 'a', variants: [{ id: 1, price: '90', available: true }] }];

test('one-off run: summary with dbSizeMB, one JobRun', async () => {
  await fx();
  const r = await priceRefresh({ trigger: 'script', stores: ['k.com', 'gone.com'], fetcher: feed, retryDelayMs: 0 });
  assert.strictEqual(r.ran, true);
  const runs = await JobRun.find().lean();
  assert.strictEqual(runs.length, 1);
  const run = runs[0];
  assert.strictEqual(run.job, 'priceRefresh');
  assert.strictEqual(run.trigger, 'script');
  assert.strictEqual(run.status, 'partial'); // gone.com has no store
  assert.strictEqual(run.summary.priceChanges, 1);
  assert.strictEqual(typeof run.summary.dbSizeMB, 'number');
  assert.ok(run.finishedAt >= run.startedAt);
  assert.strictEqual(run.errorLog[0].scope, 'gone.com');
});

test('second concurrent run is skipped (lock held); a later run works', async () => {
  await fx();
  let release;
  const slow = () => new Promise((r) => { release = () => r([]); });
  const first = await startPriceRefresh({ trigger: 'admin', stores: ['k.com'], fetcher: slow, retryDelayMs: 0 });
  assert.strictEqual(first.ran, true);
  assert.ok(first.runId);
  assert.strictEqual((await JobRun.findById(first.runId)).status, 'running');
  const second = await startPriceRefresh({ trigger: 'admin', stores: ['k.com'], fetcher: feed });
  assert.deepStrictEqual(second, { ran: false });
  for (let i = 0; !release && i < 5000; i++) await new Promise((r) => setTimeout(r, 1));
  assert.ok(release, "fetcher was called");
  release();
  const finished = await first.done;
  assert.strictEqual(finished.status, 'ok');
  assert.strictEqual(await JobRun.countDocuments(), 1);
  const third = await startPriceRefresh({ trigger: 'admin', stores: ['k.com'], fetcher: feed });
  assert.strictEqual(third.ran, true);
  await third.done;
  assert.strictEqual(await JobRun.countDocuments(), 2);
});

test('a crash inside the refresh is logged as a failed JobRun', async () => {
  const r = await priceRefresh({ stores: null }); // not iterable: refreshPrices throws
  assert.strictEqual(r.ran, true);
  assert.strictEqual(r.result.status, 'failed');
  assert.strictEqual((await JobRun.findOne()).errorLog[0].scope, 'job');
});

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const { nightlyRecompute } = require('../cron/jobs/nightlyRecompute');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Offer = require('../models/Offer');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

const daysAgo = (n) => new Date(Date.now() - n * 24 * 3600 * 1000);

test('stale flag, lowestPrice excludes stale, scores recomputed', async () => {
  const cat = await Category.create({
    name: 'P', slug: 'p',
    scoreConfig: [{ key: 'value', label: 'Value', source: 'computed', weight: 1 }],
  });
  const store = await Store.create({ name: 'S', slug: 's', domain: 's.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const mk = (slug, status = 'published') => Product.create({ title: slug, slug, categoryId: cat._id, status });
  const a = await mk('a'); const b = await mk('b'); const draft = await mk('d', 'draft');
  const off = (p, price, checked) => Offer.create({ productId: p._id, storeId: store._id, storeUrl: 'https://s.com/x', affiliated: true, price, status: 'active', lastCheckedAt: checked });
  const cheapOld = await off(a, 100, daysAgo(20));
  const dearFresh = await Offer.create({ productId: a._id, storeId: (await Store.create({ name: 'T', slug: 't', domain: 't.com', cuelinks: { campaignId: 2, accessStatus: 'open' } }))._id, storeUrl: 'https://t.com/x', affiliated: true, price: 300, status: 'active', lastCheckedAt: daysAgo(1) });
  await off(b, 200, daysAgo(2));
  await off(draft, 50, daysAgo(40));

  const r = await nightlyRecompute();
  assert.strictEqual(r.ran, true);
  assert.strictEqual(r.result.staleOffers, 2); // cheapOld + the draft's offer (all offers are flagged)
  assert.strictEqual((await Offer.findById(cheapOld._id)).status, 'stale');
  assert.strictEqual((await Offer.findById(dearFresh._id)).status, 'active');

  const pa = await Product.findById(a._id);
  assert.strictEqual(pa.lowestPrice, 300);
  assert.strictEqual(pa.offerCount, 1);
  const pb = await Product.findById(b._id);
  assert.strictEqual(pb.lowestPrice, 200);
  // value is inverted percentile of lowestPrice: cheaper b (200) beats a (300)
  assert.strictEqual(pb.scores.get('value'), 100);
  assert.strictEqual(pa.scores.get('value'), 0);
  assert.strictEqual(pb.sanaviaScore, 100);
  assert.strictEqual((await Product.findById(draft._id)).sanaviaScore, undefined);
});

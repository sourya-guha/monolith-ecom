const { test, before, after } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const app = require('../server');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const { runSmoke } = require('../scripts/smoke');

let server;
before(async () => {
  await db.setup();
  const cat = await Category.create({ name: 'Protein', slug: 'protein' });
  const store = await Store.create({ name: 'MB', slug: 'mb', domain: 'muscleblaze.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const product = await Product.create({ title: 'Whey', slug: 'mb-whey', categoryId: cat._id, status: 'published' });
  await Offer.create({
    productId: product._id, storeId: store._id, storeUrl: 'https://www.muscleblaze.com/p/1',
    affiliateUrl: 'https://linksredirect.com/?cid=1&source=api&url=https%3A%2F%2Fwww.muscleblaze.com%2Fp%2F1',
    affiliated: true, price: 2000, status: 'active',
  });
  await new Promise((r) => { server = app.listen(0, r); });
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await db.teardown();
});

test('smoke checks pass against a seeded app', async () => {
  const r = await runSmoke(`http://127.0.0.1:${server.address().port}`, () => {});
  assert.strictEqual(r.ok, true, JSON.stringify(r.results.filter((x) => !x.ok)));
  assert.strictEqual(r.results.length, 5);
});

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const db = require('./helpers/db');
const { authed } = require('./helpers/auth');
const app = require('../server');
const cuelinks = require('../services/cuelinks');
const importer = require('../services/importer');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

let calls;
beforeEach(() => {
  calls = 0;
  cuelinks.convertLink = async (u) => { calls++; return { trackingUrl: `https://linksredirect.com/?url=${encodeURIComponent(u)}`, affiliated: true }; };
});

const post = (path, csv) => authed(request(app).post(`/api/admin/import/${path}`).send({ csv }));
async function fx() {
  await Category.create({ name: 'Protein', slug: 'protein' });
  await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
}
const H = 'product_slug,title,brand,category_slug,image_url,store_url,price,mrp,in_stock,spec.protein_g\n';

test('preview reports row errors and writes nothing', async () => {
  await fx();
  const csv = H +
    ',Whey 1kg,MB,protein,https://img.x/a.jpg,https://www.mb.com/whey?utm_source=z,2000,2500,yes,24\n' +
    ',Bad,MB,nope,,https://mb.com/x,abc,,maybe,\n' +
    ',Other,MB,protein,,https://unknown.com/x,10,,,\n';
  const r = await post('preview', csv);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.valid, 1);
  assert.strictEqual(r.body.invalid, 2);
  const fields = r.body.rows[1].errors.map((e) => e.field).sort();
  assert.deepStrictEqual(fields, ['category_slug', 'in_stock', 'price']);
  assert.strictEqual(r.body.rows[2].errors[0].field, 'store_url');
  assert.strictEqual(await Product.countDocuments(), 0);
  assert.strictEqual(await Offer.countDocuments(), 0);
  assert.strictEqual(calls, 0);
});

test('commit upserts products and offers, skips invalid rows, is idempotent', async () => {
  await fx();
  const csv = H +
    ',Whey 1kg,MB,protein,https://img.x/a.jpg,https://mb.com/whey,2000,2500,true,24\n' +
    'creatine-x,Creatine,MB,protein,,https://mb.com/creatine,500,,,\n' +
    ',Bad,MB,nope,,https://mb.com/x,10,,,\n';
  let r = await importer.commit(csv, { throttleMs: 0 });
  assert.deepStrictEqual(r.summary, { total: 3, productsCreated: 2, offersCreated: 2, offersUpdated: 0, inactive: 0, skipped: 1, failed: 0 });
  const p = await Product.findOne({ slug: 'creatine-x' });
  assert.ok(p);
  assert.strictEqual(p.lowestPrice, 500);
  const w = await Product.findOne({ slug: 'mb-whey-1kg' });
  assert.strictEqual(w.specs.get('protein_g'), 24);
  assert.strictEqual(calls, 2);

  r = await post('commit', csv);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.summary.offersUpdated, 2);
  assert.strictEqual(await Product.countDocuments(), 2);
  assert.strictEqual(await Offer.countDocuments(), 2);
});

test('throttles to the configured gap', async () => {
  await fx();
  const csv = H + ',A thing,MB,protein,,https://mb.com/a,1,,,\n,B thing,MB,protein,,https://mb.com/b,2,,,\n,C thing,MB,protein,,https://mb.com/c,3,,,\n';
  const t = Date.now();
  await importer.commit(csv, { throttleMs: 100 });
  assert.ok(Date.now() - t >= 190);
});

test('rejects missing columns, empty csv, >500 rows', async () => {
  await fx();
  assert.strictEqual((await post('preview', 'title,price\nx,1\n')).status, 400);
  assert.strictEqual((await post('preview', '')).status, 400);
  const many = H + ',Thing,MB,protein,,https://mb.com/a,1,,,\n'.repeat(501);
  assert.strictEqual((await post('preview', many)).status, 413);
});

test('requires admin', async () => {
  assert.strictEqual((await request(app).post('/api/admin/import/preview').send({ csv: 'a' })).status, 401);
});

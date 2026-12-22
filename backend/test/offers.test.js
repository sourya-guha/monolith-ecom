const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const { authed } = require('./helpers/auth');
const app = require('../server');
const cuelinks = require('../services/cuelinks');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

const save = (body) => authed(request(app).post('/api/admin/offers').send(body));
let affiliated;
beforeEach(() => {
  affiliated = true;
  cuelinks.convertLink = async (u) => ({ trackingUrl: affiliated ? `https://linksredirect.com/?url=${encodeURIComponent(u)}` : null, affiliated });
});

async function fx() {
  const cat = await Category.create({ name: 'P', slug: 'p' });
  const mb = await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const hk = await Store.create({ name: 'HK', slug: 'hk', domain: 'hk.com', cuelinks: { campaignId: 2, accessStatus: 'pending' } });
  const product = await Product.create({ title: 'Whey', slug: 'whey', categoryId: cat._id, status: 'published' });
  return { cat, mb, hk, product };
}

test('upsert creates, then updates the same product+store; price history; lowestPrice', async () => {
  const { product } = await fx();
  let r = await save({ productId: product._id, url: 'https://www.mb.com/whey?utm_source=x', price: 2000, mrp: 2500 });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.body.offer.status, 'active');
  assert.ok(r.body.offer.goUrl.startsWith('/go/'));
  assert.strictEqual(r.body.live, true);
  assert.strictEqual((await Product.findById(product._id)).lowestPrice, 2000);

  r = await save({ productId: product._id, url: 'https://mb.com/whey', price: 1800 });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(await Offer.countDocuments(), 1);
  assert.strictEqual((await Product.findById(product._id)).lowestPrice, 1800);
  assert.deepStrictEqual((await PriceHistory.find().sort({ at: 1 })).map((h) => h.price), [2000, 1800]);

  await save({ productId: product._id, url: 'https://mb.com/whey', price: 1800 });
  assert.strictEqual(await PriceHistory.countDocuments(), 2); // unchanged price: no row
});

test('not affiliated / store not linkable -> inactive with warning', async () => {
  const { product } = await fx();
  affiliated = false;
  let r = await save({ productId: product._id, url: 'https://mb.com/a', price: 100 });
  assert.strictEqual(r.body.offer.status, 'inactive');
  assert.ok(r.body.warning);
  assert.strictEqual((await Product.findById(product._id)).lowestPrice, null);
  affiliated = true;
  r = await save({ productId: product._id, url: 'https://hk.com/a', price: 100 });
  assert.strictEqual(r.body.offer.status, 'inactive');
  assert.strictEqual(r.body.offer.inactiveReason, 'store');
  cuelinks.convertLink = async () => { throw new Error('down'); };
  r = await save({ productId: product._id, url: 'https://mb.com/b', price: 50 });
  assert.strictEqual(r.status, 200);
  assert.match(r.body.warning, /down/);
});

test('inline product creation: draft by default, published with publish:true; validation', async () => {
  const { cat } = await fx();
  let r = await save({ product: { title: 'New Whey', brand: 'B', categoryId: cat._id, image: 'https://i/x.jpg' }, url: 'https://mb.com/n', price: 10 });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.body.product.status, 'draft');
  assert.strictEqual(r.body.live, false);
  const p = await Product.findOne({ slug: r.body.product.slug });
  assert.deepStrictEqual(p.images, ['https://i/x.jpg']);
  r = await save({ product: { title: 'New Whey', brand: 'B', categoryId: cat._id }, url: 'https://mb.com/n2', price: 10, publish: true });
  assert.strictEqual(r.body.product.status, 'published');
  assert.strictEqual(r.body.product.slug, 'b-new-whey-2');
  assert.strictEqual((await save({ url: 'https://mb.com/n', price: 1 })).status, 400);
  assert.strictEqual((await save({ productId: new mongoose.Types.ObjectId(), url: 'https://mb.com/n', price: 1 })).status, 404);
  assert.strictEqual((await save({ product: { title: 'x', categoryId: new mongoose.Types.ObjectId() }, url: 'https://mb.com/n', price: 1 })).status, 422);
  assert.strictEqual((await save({ productId: p._id, url: 'https://nostore.com/n', price: 1 })).status, 422);
  assert.strictEqual((await save({ productId: p._id, url: 'https://mb.com/n', price: -1 })).body.field, 'price');
});

test('patch / delete recompute', async () => {
  const { product } = await fx();
  const r = await save({ productId: product._id, url: 'https://mb.com/w', price: 900 });
  const id = r.body.offer._id;
  let u = await authed(request(app).patch(`/api/admin/offers/${id}`).send({ price: 800 }));
  assert.strictEqual(u.status, 200);
  assert.strictEqual((await Product.findById(product._id)).lowestPrice, 800);
  assert.strictEqual(await PriceHistory.countDocuments(), 2);
  u = await authed(request(app).patch(`/api/admin/offers/${id}`).send({ status: 'inactive' }));
  assert.strictEqual(u.body.offer.inactiveReason, 'manual');
  assert.strictEqual((await Product.findById(product._id)).lowestPrice, null);
  u = await authed(request(app).patch(`/api/admin/offers/${id}`).send({ status: 'active' }));
  assert.strictEqual(u.body.offer.status, 'active');
  const d = await authed(request(app).delete(`/api/admin/offers/${id}`));
  assert.strictEqual(d.status, 200);
  assert.strictEqual((await Product.findById(product._id)).offerCount, 0);
  assert.strictEqual((await authed(request(app).delete(`/api/admin/offers/${id}`))).status, 404);
});

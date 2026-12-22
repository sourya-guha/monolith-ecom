const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const db = require('./helpers/db');
const { authed } = require('./helpers/auth');
const app = require('../server');
const Store = require('../models/Store');
const Offer = require('../models/Offer');
const Product = require('../models/Product');

before(async () => { await db.setup(); await Product.init(); });
after(db.teardown);
beforeEach(db.clear);

const api = (m, p, body) => authed(request(app)[m](`/api/admin${p}`).send(body));

test('auth is required on every admin route', async () => {
  for (const p of ['/products', '/categories', '/articles', '/stores']) {
    assert.strictEqual((await request(app).get(`/api/admin${p}`)).status, 401);
  }
});

test('category -> product create/publish -> public; claim warnings; validation', async () => {
  let r = await api('post', '/categories', { name: 'Protein', specFields: [{ key: 'proteinPerServingG', label: 'Protein', type: 'number', filterable: true }], scoreConfig: [{ key: 'value', label: 'Value', source: 'computed' }], valueMetric: { key: 'pricePerServing', label: '₹/serving' } });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.body.category.slug, 'protein');
  const catId = r.body.category._id;
  assert.strictEqual((await api('post', '/categories', { name: 'Protein', slug: 'protein' })).status, 409);

  assert.strictEqual((await api('post', '/products', { brand: 'X' })).body.field, 'title');
  assert.strictEqual((await api('post', '/products', { title: 'Whey', categoryId: 'abc' })).body.field, 'categoryId');
  assert.strictEqual((await api('post', '/products', { title: 'Whey', categoryId: catId, scores: { a: 500 } })).body.message, 'scores.a must be <= 100');

  r = await api('post', '/products', {
    title: 'Whey Gold', brand: 'Acme', categoryId: catId, specs: { proteinPerServingG: 24 },
    summary: 'Helps cure fatigue', pros: ['Prevents cramps'], images: ['https://img/x.jpg'], bogus: 'dropped',
    supplement: { servingsPerPack: 30 },
  });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.body.product.slug, 'acme-whey-gold');
  assert.strictEqual(r.body.product.bogus, undefined);
  assert.deepStrictEqual(r.body.claimWarnings, [{ field: 'summary', words: ['cure'] }, { field: 'pros', words: ['prevents'] }]);
  const id = r.body.product._id;

  assert.strictEqual((await request(app).get('/api/public/products/acme-whey-gold')).status, 404); // draft
  const store = await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  await Offer.create({ productId: id, storeId: store._id, storeUrl: 'https://mb.com/w', affiliated: true, price: 3000, status: 'active' });

  r = await api('patch', `/products/${id}`, { status: 'published', summary: 'Plain summary' });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.claimWarnings.map((w) => w.field), ['pros']);
  assert.ok(r.body.product.publishedAt);
  assert.strictEqual(r.body.product.lowestPrice, 3000);
  assert.strictEqual(r.body.product.valueMetric, 100);
  assert.ok(r.body.product.sanaviaScore != null);

  const pub = await request(app).get('/api/public/products?category=protein');
  assert.strictEqual(pub.body.total, 1);
  assert.strictEqual((await api('get', `/products/${id}`)).body.offers.length, 1);
  assert.strictEqual((await api('get', '/products?status=draft')).body.total, 0);

  assert.strictEqual((await api('delete', `/categories/${catId}`)).status, 409);
  assert.strictEqual((await api('delete', `/products/${id}`)).status, 200);
  assert.strictEqual(await Offer.countDocuments(), 0);
  assert.strictEqual((await api('delete', `/categories/${catId}`)).status, 200);
  assert.strictEqual((await api('get', `/products/${id}`)).status, 404);
});

test('articles CRUD and stores patch', async () => {
  let r = await api('post', '/articles', { title: 'Guide', body: 'This treats everything', status: 'published' });
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual(r.body.claimWarnings, [{ field: 'body', words: ['treats'] }]);
  const id = r.body.article._id;
  assert.strictEqual((await request(app).get('/api/public/articles/guide')).status, 200);
  r = await api('patch', `/articles/${id}`, { status: 'draft' });
  assert.strictEqual(r.body.article.status, 'draft');
  assert.strictEqual((await request(app).get('/api/public/articles/guide')).status, 404);
  assert.strictEqual((await api('delete', `/articles/${id}`)).status, 200);

  r = await api('post', '/articles', { title: 'Sourced', sources: [{ title: 'WHO', url: 'https://who.int/x' }] });
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual(r.body.article.sources, [{ title: 'WHO', url: 'https://who.int/x' }]);
  assert.strictEqual((await api('post', '/articles', { title: 'Bad', sources: [{ title: 'x', url: 'javascript:alert(1)' }] })).status, 400);
  assert.strictEqual((await api('post', '/articles', { title: 'Bad2', sources: [{ title: 'x', url: 'nope' }] })).status, 400);
  assert.strictEqual((await api('post', '/articles', { title: 'Many', sources: Array.from({ length: 21 }, () => ({ url: 'https://a.com' })) })).status, 400);

  const s = await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  r = await api('patch', `/stores/${s._id}`, { active: false, logo: 'l.png', domain: 'evil.com' });
  assert.strictEqual(r.body.store.active, false);
  assert.strictEqual(r.body.store.domain, 'mb.com');
  assert.strictEqual(r.body.store.linkable, false);
  assert.strictEqual((await api('get', '/stores')).body.total, 1);
});

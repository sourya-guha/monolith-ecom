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

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

const post = (body, auth = true) => {
  const r = request(app).post('/api/admin/links/preview').send(body);
  return auth ? authed(r) : r;
};

test('requires admin auth', async () => {
  assert.strictEqual((await post({ url: 'https://x.com' }, false)).status, 401);
});

test('known store + product match', async () => {
  await Store.create({ name: 'MuscleBlaze', slug: 'muscleblaze', domain: 'muscleblaze.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const cat = new mongoose.Types.ObjectId();
  await Product.create({ title: 'MuscleBlaze Biozyme Performance Whey 1kg', slug: 'mb-biozyme', brand: 'MuscleBlaze', categoryId: cat });
  await Product.create({ title: 'Unrelated Yoga Mat', slug: 'yoga', categoryId: cat });
  const seen = [];
  cuelinks.convertLink = async (u) => { seen.push(u); return { trackingUrl: 'https://linksredirect.com/?x', affiliated: true }; };
  const r = await post({ url: 'https://www.muscleblaze.com/biozyme-performance-whey-1kg/p/123?utm_source=a#frag' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.normalisedUrl, 'https://www.muscleblaze.com/biozyme-performance-whey-1kg/p/123');
  assert.strictEqual(r.body.store.slug, 'muscleblaze');
  assert.strictEqual(r.body.store.linkable, true);
  assert.strictEqual(r.body.affiliated, true);
  assert.strictEqual(r.body.trackingUrl, 'https://linksredirect.com/?x');
  assert.deepStrictEqual(r.body.matchedProducts.map((p) => p.slug), ['mb-biozyme']);
  assert.strictEqual(seen[0], r.body.normalisedUrl);
});

test('unknown domain -> store null; paused store -> status; convert error -> 200', async () => {
  cuelinks.convertLink = async () => { throw new Error('cuelinks down'); };
  let r = await post({ url: 'https://unknown.example/p/1' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.store, null);
  assert.strictEqual(r.body.affiliated, false);

  await Store.create({ name: 'Paused', slug: 'paused', domain: 'paused.com', cuelinks: { campaignId: 2, accessStatus: 'paused' } });
  r = await post({ url: 'https://shop.paused.com/a-b-c' });
  assert.strictEqual(r.body.store.accessStatus, 'paused');
  assert.strictEqual(r.body.store.linkable, false);
  assert.strictEqual(r.body.trackingUrl, null);
  assert.strictEqual(r.body.error, 'cuelinks down');
  assert.strictEqual((await post({ url: 'nope' })).status, 400);
});

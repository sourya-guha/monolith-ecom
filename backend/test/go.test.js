const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const request = require('supertest');
const db = require('./helpers/db');
const app = require('../server');
const Store = require('../models/Store');
const Offer = require('../models/Offer');
const Product = require('../models/Product');
const Click = require('../models/Click');
const { isBot } = require('../services/botFilter');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const AFF = 'https://linksredirect.com/?cid=1&source=api&url=https%3A%2F%2Fwww.muscleblaze.com%2Fp%2F1';
const front = () => (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

async function fixture({ status = 'active', access = 'open' } = {}) {
  const store = await Store.create({ name: 'MB', slug: 'mb', domain: 'muscleblaze.com', cuelinks: { campaignId: 1, accessStatus: access } });
  const product = await Product.create({ title: 'Whey', slug: 'mb-whey', categoryId: new mongoose.Types.ObjectId(), status: 'published' });
  const offer = await Offer.create({
    productId: product._id, storeId: store._id, storeUrl: 'https://www.muscleblaze.com/p/1',
    affiliateUrl: AFF, affiliated: true, price: 2000, status,
  });
  return { store, product, offer };
}

async function waitFor(fn, ms = 2000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
}

test('isBot', () => {
  assert.strictEqual(isBot(UA), false);
  assert.strictEqual(isBot('Googlebot/2.1 (+http://www.google.com/bot.html)'), true);
  assert.strictEqual(isBot('curl/8.4.0'), true);
  assert.strictEqual(isBot(''), true);
});

test('active offer -> 302 to affiliateUrl with subid, Click recorded', async () => {
  const { offer, product, store } = await fixture();
  const res = await request(app).get(`/go/${offer._id}`).set('User-Agent', UA).set('Referer', 'https://sanavia.in/p/mb-whey?x=1');
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers['cache-control'], 'no-store');
  const loc = new URL(res.headers.location);
  assert.strictEqual(loc.host, 'linksredirect.com');
  assert.strictEqual(loc.searchParams.get('url'), 'https://www.muscleblaze.com/p/1');
  const subid = loc.searchParams.get('subid');
  assert.match(subid, /^[a-f0-9]{24}$/);
  const click = await waitFor(() => Click.findById(subid).lean());
  assert.ok(click, 'click row exists');
  assert.strictEqual(String(click.offerId), String(offer._id));
  assert.strictEqual(String(click.productId), String(product._id));
  assert.strictEqual(String(click.storeId), String(store._id));
  assert.strictEqual(click.page, '/p/mb-whey');
  assert.match(click.ipHash, /^[a-f0-9]{64}$/);
});

test('bot UA -> 302, no Click', async () => {
  const { offer } = await fixture();
  const res = await request(app).get(`/go/${offer._id}`).set('User-Agent', 'Googlebot/2.1 (+http://www.google.com/bot.html)');
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.location, AFF);
  await new Promise((r) => setTimeout(r, 200));
  assert.strictEqual(await Click.countDocuments(), 0);
});

test('inactive offer -> product page', async () => {
  const { offer } = await fixture({ status: 'inactive' });
  const res = await request(app).get(`/go/${offer._id}`).set('User-Agent', UA);
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.location, `${front()}/p/mb-whey?unavailable=1`);
  assert.strictEqual(await Click.countDocuments(), 0);
});

test('non-linkable store -> product page', async () => {
  const { offer } = await fixture({ access: 'pending' });
  const res = await request(app).get(`/go/${offer._id}`).set('User-Agent', UA);
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.location, `${front()}/p/mb-whey?unavailable=1`);
});

test('bad or unknown id -> 404 JSON', async () => {
  const bad = await request(app).get('/go/not-an-id').set('User-Agent', UA);
  assert.strictEqual(bad.status, 404);
  assert.ok(bad.body.message);
  const unknown = await request(app).get(`/go/${new mongoose.Types.ObjectId()}`).set('User-Agent', UA);
  assert.strictEqual(unknown.status, 404);
});

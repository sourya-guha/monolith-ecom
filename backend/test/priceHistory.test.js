// T8.2: every writer goes through recordPriceChange (price OR stock change, storeId, inStock).
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const cuelinks = require('../services/cuelinks');
const { importStore } = require('../services/feeds/importFeed');
const { upsertOffer } = require('../services/offerUpsert');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);
beforeEach(() => {
  cuelinks.convertLink = async (u) => ({ trackingUrl: `https://linksredirect.com/?url=${encodeURIComponent(u)}`, affiliated: true });
});

let nextId = 1;
const variant = (title, price, available = true) => ({ id: nextId++, title, price: String(price), available, compare_at_price: null });
const raw = (title, variants) => ({
  id: nextId++, title, handle: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  vendor: 'V', product_type: '', tags: [], images: [{ src: '//cdn/x.jpg' }], variants,
});

test('feed import: new -> 1 row, unchanged -> 0, stock-only -> 1, price -> 1 (with storeId, inStock)', async () => {
  await Category.create({ name: 'Mattress', slug: 'mattress' });
  const store = await Store.create({ name: 'Kurlon', slug: 'kurlon', domain: 'kurlon.com', cuelinks: { campaignId: 7, accessStatus: 'open' } });
  const feed = [raw('Pure Coir Mattress', [variant('Default Title', 7000)])];
  const run = () => importStore('kurlon.com', { items: feed, commit: true, throttleMs: 0 });

  await run();
  assert.strictEqual(await PriceHistory.countDocuments(), 1);
  const first = await PriceHistory.findOne().lean();
  assert.strictEqual(String(first.storeId), String(store._id));
  assert.strictEqual(first.inStock, true);

  await run();
  assert.strictEqual(await PriceHistory.countDocuments(), 1, 'unchanged: no row');

  feed[0].variants[0].available = false;
  await run();
  assert.strictEqual(await PriceHistory.countDocuments(), 2, 'stock-only change: one row');
  const oos = await PriceHistory.findOne().sort({ _id: -1 }).lean();
  assert.deepStrictEqual([oos.price, oos.inStock], [7000, false]);

  feed[0].variants[0].available = true;
  feed[0].variants[0].price = '6500';
  await run();
  assert.strictEqual(await PriceHistory.countDocuments(), 3);
  assert.strictEqual((await Offer.findOne()).price, 6500);
});

test('Quick Add / CSV upsert: stock-only change writes a row', async () => {
  const cat = await Category.create({ name: 'Protein', slug: 'protein' });
  await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const p = await Product.create({ title: 'Whey', slug: 'whey', categoryId: cat._id, status: 'published' });
  await upsertOffer({ productId: p._id, url: 'https://mb.com/whey', price: 2000 });
  await upsertOffer({ productId: p._id, url: 'https://mb.com/whey', price: 2000 });
  assert.strictEqual(await PriceHistory.countDocuments(), 1);
  await upsertOffer({ productId: p._id, url: 'https://mb.com/whey', price: 2000, inStock: false });
  assert.strictEqual(await PriceHistory.countDocuments(), 2);
});

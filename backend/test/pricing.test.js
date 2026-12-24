const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');
const { recomputeProduct, recordPriceChange } = require('../services/pricing');

const oid = () => new mongoose.Types.ObjectId();
before(db.setup);
after(db.teardown);
beforeEach(db.clear);

async function fixture() {
  const cat = await Category.create({ name: 'Protein', slug: 'protein', valueMetric: { key: 'pricePerGramProtein' } });
  const p = await Product.create({
    title: 'Whey', slug: 'whey', categoryId: cat._id,
    supplement: { servingsPerPack: 30, proteinPerServingG: 24 },
  });
  const mk = (price, extra) => Offer.create({ productId: p._id, storeId: oid(), storeUrl: 'https://x.com', price, status: 'active', ...extra });
  return { p, mk };
}

test('recomputeProduct ignores out-of-stock and inactive offers', async () => {
  const { p, mk } = await fixture();
  await mk(1500, {});
  const cheap = await mk(1800 - 400, {}); // 1400, active in stock
  await mk(900, { inStock: false });
  await mk(800, { status: 'inactive' });
  const r = await recomputeProduct(p._id);
  assert.strictEqual(r.lowestPrice, 1400);
  assert.strictEqual(String(r.lowestOfferId), String(cheap._id));
  assert.strictEqual(r.offerCount, 2);
  assert.strictEqual(r.valueMetric, Math.round((1400 / (30 * 24)) * 100) / 100);
});

test('recomputeProduct with no usable offers clears fields', async () => {
  const { p, mk } = await fixture();
  await mk(500, { inStock: false });
  const r = await recomputeProduct(p._id);
  assert.strictEqual(r.lowestPrice, null);
  assert.strictEqual(r.offerCount, 0);
  assert.strictEqual(r.valueMetric, null);
  assert.strictEqual(await recomputeProduct(oid()), null);
});

test('recordPriceChange: unchanged -> 0 rows, price -> 1, stock-only -> 1, new -> 1', async () => {
  const { mk } = await fixture();
  const storeId = oid();
  const o = await mk(100, { storeId });
  assert.ok(await recordPriceChange(o, {})); // new offer
  assert.strictEqual(await PriceHistory.countDocuments(), 1);
  assert.strictEqual(await recordPriceChange(o, { oldPrice: 100, oldInStock: true }), null); // unchanged
  assert.strictEqual(await PriceHistory.countDocuments(), 1);
  o.price = 90;
  assert.ok(await recordPriceChange(o, { oldPrice: 100, oldInStock: true })); // price change
  assert.strictEqual(await PriceHistory.countDocuments(), 2);
  o.inStock = false;
  const row = await recordPriceChange(o, { oldPrice: 90, oldInStock: true }); // stock-only change
  assert.ok(row);
  assert.strictEqual(row.inStock, false);
  assert.strictEqual(row.price, 90);
  assert.strictEqual(String(row.storeId), String(storeId));
  assert.strictEqual(await PriceHistory.countDocuments(), 3);
});

test('computeValueMetric falls back to specs when the supplement block is empty (CSV imports)', () => {
  const { computeValueMetric } = require('../services/pricing');
  const fromSpecs = { supplement: {}, specs: new Map([['servingsPerPack', 30], ['proteinPerServingG', 25]]) };
  assert.strictEqual(computeValueMetric('pricePerGramProtein', 1500, fromSpecs), 2);
  assert.strictEqual(computeValueMetric('pricePerServing', 1500, fromSpecs), 50);
  const supplementWins = { supplement: { servingsPerPack: 10, proteinPerServingG: 30 }, specs: { servingsPerPack: 99 } };
  assert.strictEqual(computeValueMetric('pricePerServing', 1000, supplementWins), 100);
  assert.strictEqual(computeValueMetric('pricePerGramProtein', 1000, { specs: {} }), null);
});

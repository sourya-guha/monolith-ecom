const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');

const oid = () => new mongoose.Types.ObjectId();
const dup = /E11000|duplicate/;

before(async () => {
  await db.setup();
  await Offer.syncIndexes();
  await PriceHistory.syncIndexes();
});
after(db.teardown);

test('Offer: unique {productId, storeId}', async () => {
  const productId = oid(); const storeId = oid();
  await Offer.create({ productId, storeId, storeUrl: 'https://a.com/x', price: 100 });
  await assert.rejects(Offer.create({ productId, storeId, storeUrl: 'https://a.com/y', price: 90 }), dup);
  await Offer.create({ productId, storeId: oid(), storeUrl: 'https://b.com/x', price: 95 });
});

test('PriceHistory index', async () => {
  const ph = (await PriceHistory.collection.indexes()).map((i) => i.name);
  assert.ok(ph.includes('productId_1_at_1'));
});

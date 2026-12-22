const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Product = require('../models/Product');

const oid = () => new mongoose.Types.ObjectId();
const dup = /E11000|duplicate/;

before(async () => {
  await db.setup();
  await Product.syncIndexes();
});
after(db.teardown);

test('Product: unique slug, indexes, Map specs', async () => {
  const categoryId = oid();
  await Product.create({ title: 'P', slug: 'p', categoryId, specs: { vegan: true } });
  await assert.rejects(Product.create({ title: 'Q', slug: 'p', categoryId }), dup);
  const names = (await Product.collection.indexes()).map((i) => i.name);
  for (const n of ['categoryId_1_status_1_lowestPrice_1', 'categoryId_1_sanaviaScore_-1', 'goals_1', 'brand_1']) {
    assert.ok(names.includes(n), `missing ${n}`);
  }
  assert.ok(names.some((n) => n.includes('text')));
  assert.strictEqual((await Product.findOne({ slug: 'p' })).specs.get('vegan'), true);
});

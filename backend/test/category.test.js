const { test, before, after } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const Category = require('../models/Category');
const { seed, CATEGORIES } = require('../scripts/seedCategories');

before(db.setup);
after(db.teardown);

test('seed is idempotent', async () => {
  await Category.syncIndexes();
  await seed();
  await seed();
  assert.strictEqual(await Category.countDocuments(), CATEGORIES.length);
  const p = await Category.findOne({ slug: 'protein' });
  assert.ok(p.specFields.length >= 6);
  assert.strictEqual(p.valueMetric.key, 'pricePerGramProtein');
});

test('slug unique', async () => {
  await assert.rejects(Category.create({ name: 'X', slug: 'protein' }), /duplicate|E11000/);
});

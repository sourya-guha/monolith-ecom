const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const Category = require('../models/Category');
const Product = require('../models/Product');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

// ---- T9.1: model fields ----
test('existing categories (no v2 fields stored) load as tier 1 types', async () => {
  // Insert raw, the way v1 documents exist in the database today.
  await Category.collection.insertOne({ name: 'Protein Powder', slug: 'protein', active: true, order: 1 });
  const c = await Category.findOne({ slug: 'protein' });
  assert.strictEqual(c.kind, 'type');
  assert.strictEqual(c.tier, 1);
  assert.strictEqual(c.visible, undefined); // never computed yet
  assert.strictEqual(c.productCount, 0);
  assert.strictEqual(c.scoring.status, 'none');
  assert.deepStrictEqual(c.picks.toObject(), []);
});

test('group / tier / picks fields validate', async () => {
  const g = await Category.create({ name: 'Supplements & Nutrition', slug: 'supplements-nutrition', kind: 'group', tier: 1 });
  assert.strictEqual(g.kind, 'group');
  await assert.rejects(Category.create({ name: 'X', slug: 'x', kind: 'section' }));
  await assert.rejects(Category.create({ name: 'Y', slug: 'y', tier: 3 }));
  const t = await Category.create({
    name: 'P', slug: 'p', parentId: g._id,
    picks: [{ key: 'best-vegan', label: 'Best vegan', rank: 'score', filter: { proteinSource: ['pea'] } }],
  });
  assert.deepStrictEqual(t.picks[0].filter, { proteinSource: ['pea'] });
});

test('products default to indexable', async () => {
  const c = await Category.create({ name: 'P', slug: 'p' });
  const p = await Product.create({ title: 'A', slug: 'a', categoryId: c._id });
  assert.strictEqual(p.indexable, true);
});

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

// ---- T9.2: tree data + seed ----
const { TREE } = require('../seed/categoryTree');
const { seedTree } = require('../scripts/seedCategoryTree');
const { CATEGORIES: V1 } = require('../scripts/seedCategories');

test('tree data: 22 groups (11 per tier), 152 types, unique slugs, all 16 v1 types placed', () => {
  assert.strictEqual(TREE.length, 22);
  assert.strictEqual(TREE.filter((g) => g.tier === 1).length, 11);
  assert.strictEqual(TREE.filter((g) => g.tier === 2).length, 11);
  assert.ok(TREE.filter((g) => g.tier === 2).every((g) => g.types.length === 0));
  const types = TREE.flatMap((g) => g.types);
  assert.strictEqual(types.length, 152);
  const slugs = [...TREE.map((g) => g.slug), ...types.map((x) => x.slug)];
  assert.strictEqual(new Set(slugs).size, slugs.length, 'duplicate slug');
  for (const s of slugs) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  const existing = types.filter((x) => x.existing).map((x) => x.slug).sort();
  assert.deepStrictEqual(existing, V1.map((c) => c.slug).sort());
  const groupOf = (slug) => TREE.find((g) => g.types.some((x) => x.slug === slug)).slug;
  assert.strictEqual(groupOf('smart-scale'), 'home-health-devices');
  // merged duplicates appear once
  const names = types.map((x) => x.name.toLowerCase());
  for (const n of ['calcium + d3', 'magnesium glycinate', 'iron & folate', 'ice packs']) assert.ok(!names.includes(n), n);
});

async function seedV1() {
  for (const c of V1) await Category.create({ ...c, intro: `v1 intro ${c.slug}`, active: true });
}

test('seed: dry run writes nothing; commit creates the tree and re-parents v1 types; second run 0 changes', async () => {
  await seedV1();
  const dry = await seedTree();
  assert.strictEqual(dry.groups, 22);
  assert.strictEqual(dry.types, 152);
  assert.strictEqual(dry.creates.length, 22 + 152 - 16);
  assert.strictEqual(dry.updates.length, 16); // every v1 type gets a parent
  assert.strictEqual(await Category.countDocuments(), 16);

  const before = await Category.findOne({ slug: 'protein' }).lean();
  const r = await seedTree({ commit: true });
  assert.strictEqual(r.creates.length, 158);
  assert.strictEqual(await Category.countDocuments(), 22 + 152);

  const hhd = await Category.findOne({ slug: 'home-health-devices' }).lean();
  assert.strictEqual(hhd.kind, 'group');
  assert.strictEqual(hhd.parentId, null);
  const scale = await Category.findOne({ slug: 'smart-scale' }).lean();
  assert.strictEqual(String(scale.parentId), String(hhd._id));
  assert.strictEqual(scale.kind, 'type');

  // v1 data untouched
  const after = await Category.findOne({ slug: 'protein' }).lean();
  assert.strictEqual(after.name, before.name);
  assert.strictEqual(after.intro, 'v1 intro protein');
  assert.deepStrictEqual(after.specFields, before.specFields);
  assert.deepStrictEqual(after.scoreConfig, before.scoreConfig);

  const again = await seedTree({ commit: true });
  assert.strictEqual(again.creates.length, 0);
  assert.strictEqual(again.updates.length, 0);
  assert.strictEqual(again.unchanged, 174);
});

test('seed: never deletes or renames, keeps admin-written intro, sets tier 2 on groups', async () => {
  await Category.create({ name: 'Custom', slug: 'custom-thing' });
  await Category.create({ name: 'My Sleep Section', slug: 'sleep', intro: 'Hand-written intro' });
  await seedTree({ commit: true });
  assert.ok(await Category.findOne({ slug: 'custom-thing' }));
  const sleep = await Category.findOne({ slug: 'sleep' }).lean();
  assert.strictEqual(sleep.name, 'My Sleep Section');
  assert.strictEqual(sleep.intro, 'Hand-written intro');
  assert.strictEqual(sleep.kind, 'group');
  const kids = await Category.findOne({ slug: 'kids-health' }).lean();
  assert.strictEqual(kids.tier, 2);
  assert.strictEqual(kids.kind, 'group');
});

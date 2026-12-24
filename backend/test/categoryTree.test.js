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

// ---- T9.3: visibility + thin-page rule ----
const { recomputeVisibility, recomputeIndexable, isIndexable } = require('../services/categoryTree');

async function tree() {
  const g = await Category.create({ name: 'G', slug: 'g', kind: 'group' });
  const a = await Category.create({ name: 'A', slug: 'a-type', parentId: g._id });
  const b = await Category.create({ name: 'B', slug: 'b-type', parentId: g._id });
  return { g, a, b };
}
const mkProducts = (cat, n, extra = {}) => Promise.all(Array.from({ length: n }, (_, i) => Product.create({
  title: `${cat.slug} ${i}`, slug: `${cat.slug}-${i}`, categoryId: cat._id, status: 'published', lowestPrice: 100 + i, ...extra,
})));

test('visibility: 4 products → type hidden; 5 → visible; group visible iff a type is', async () => {
  const { g, a, b } = await tree();
  await mkProducts(a, 4);
  await Product.create({ title: 'draft', slug: 'draft', categoryId: a._id, status: 'draft' });
  await recomputeVisibility();
  let [ga, ta, tb] = await Promise.all([g, a, b].map((c) => Category.findById(c._id).lean()));
  assert.strictEqual(ta.visible, false);
  assert.strictEqual(ta.productCount, 4);
  assert.strictEqual(ta.minPrice, 100);
  assert.strictEqual(tb.visible, false);
  assert.strictEqual(ga.visible, false);
  assert.strictEqual(ga.productCount, 0);

  await Product.create({ title: 'fifth', slug: 'fifth', categoryId: a._id, status: 'published', lowestPrice: 50 });
  const r = await recomputeVisibility();
  assert.strictEqual(r.visibleTypes, 1);
  assert.strictEqual(r.visibleGroups, 1);
  [ga, ta] = await Promise.all([g, a].map((c) => Category.findById(c._id).lean()));
  assert.strictEqual(ta.visible, true);
  assert.strictEqual(ta.minPrice, 50);
  assert.strictEqual(ga.visible, true);
  assert.strictEqual(ga.productCount, 5);
  assert.strictEqual(ga.minPrice, 50);

  assert.strictEqual((await recomputeVisibility()).changed, 0); // idempotent

  await Category.updateOne({ _id: a._id }, { active: false });
  await recomputeVisibility();
  assert.strictEqual((await Category.findById(a._id).lean()).visible, false);
  assert.strictEqual((await Category.findById(g._id).lean()).visible, false);
});

test('thin products: no summary and 2 specs → indexable false; summary or 3 specs → true; tier 2 → false', async () => {
  assert.strictEqual(isIndexable({ status: 'published', specs: { a: 1, b: 2 } }), false);
  assert.strictEqual(isIndexable({ status: 'published', specs: { a: 1, b: 2, c: false } }), true);
  assert.strictEqual(isIndexable({ status: 'published', specs: { a: 1, b: '', c: null } , summary: ' ' }), false);
  assert.strictEqual(isIndexable({ status: 'published', summary: 'Facts.' }), true);
  assert.strictEqual(isIndexable({ status: 'draft', summary: 'Facts.' }), false);
  assert.strictEqual(isIndexable({ status: 'published', summary: 'Facts.' }, 2), false);

  const { g, a } = await tree();
  const t2 = await Category.create({ name: 'T2', slug: 't2', kind: 'group', tier: 2 });
  const t2type = await Category.create({ name: 'T2 type', slug: 't2-type', parentId: t2._id }); // tier inherited from group
  const thin = await Product.create({ title: 'thin', slug: 'thin', categoryId: a._id, status: 'published', specs: { x: 1, y: 2 } });
  const rich = await Product.create({ title: 'rich', slug: 'rich', categoryId: a._id, status: 'published', summary: 'Label facts.' });
  const t2p = await Product.create({ title: 't2p', slug: 't2p', categoryId: t2type._id, status: 'published', summary: 'Label facts.' });
  const r = await recomputeIndexable();
  assert.strictEqual(r.indexable, 1);
  assert.strictEqual((await Product.findById(thin._id)).indexable, false);
  assert.strictEqual((await Product.findById(rich._id)).indexable, true);
  assert.strictEqual((await Product.findById(t2p._id)).indexable, false);
  assert.strictEqual((await recomputeIndexable()).changed, 0);
  assert.ok(g);
});

test('nightlyRecompute runs visibility and indexable', async () => {
  const { nightlyRecompute } = require('../cron/jobs/nightlyRecompute');
  const { a } = await tree();
  await mkProducts(a, 5);
  const r = await nightlyRecompute();
  assert.strictEqual(r.result.visibility.visibleTypes, 1);
  assert.strictEqual(r.result.indexable.products, 5);
  assert.strictEqual((await Category.findById(a._id).lean()).visible, true);
});

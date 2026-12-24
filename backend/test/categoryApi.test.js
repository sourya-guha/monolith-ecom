const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const db = require('./helpers/db');
const app = require('../server');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Article = require('../models/Article');
const { recomputeVisibility, recomputeIndexable } = require('../services/categoryTree');

before(async () => { await db.setup(); await Product.init(); });
after(db.teardown);
beforeEach(db.clear);

const mk = (cat, n, prefix, extra = {}) => Promise.all(Array.from({ length: n }, (_, i) => Product.create({
  title: `${prefix} ${i}`, slug: `${prefix}-${i}`, categoryId: cat._id, status: 'published',
  lowestPrice: 1000 + i * 10, sanaviaScore: 50 + i, summary: 'Label facts.', ...extra,
})));

async function seed() {
  const supp = await Category.create({ name: 'Supplements', slug: 'supplements', kind: 'group', order: 1, intro: 'Group intro' });
  const devices = await Category.create({ name: 'Devices', slug: 'devices', kind: 'group', order: 2 });
  const kids = await Category.create({ name: "Kids' Health", slug: 'kids-health', kind: 'group', tier: 2, order: 3 });
  const protein = await Category.create({ name: 'Protein', slug: 'protein', parentId: supp._id, order: 1 });
  const creatine = await Category.create({ name: 'Creatine', slug: 'creatine', parentId: supp._id, order: 2 });
  const zinc = await Category.create({ name: 'Zinc', slug: 'zinc', parentId: supp._id, order: 3 }); // 4 products: hidden
  const bp = await Category.create({ name: 'BP Monitor', slug: 'bp-monitor', parentId: devices._id }); // 0: hidden
  const kidsVit = await Category.create({ name: 'Kids Multivitamin', slug: 'kids-multivitamin', parentId: kids._id, tier: 2 });
  await mk(protein, 6, 'whey');
  await mk(creatine, 5, 'creatine');
  await mk(zinc, 4, 'zinc');
  await mk(kidsVit, 5, 'kv');
  await Product.create({ title: 'Thin', slug: 'thin', categoryId: protein._id, status: 'published', specs: { a: 1 } });
  await Article.create({ title: 'How to choose protein', slug: 'protein-guide', categoryId: protein._id, status: 'published', publishedAt: new Date() });
  await recomputeVisibility();
  await recomputeIndexable();
  return { supp, devices, kids, protein, creatine, zinc, bp, kidsVit };
}

test('GET /categories/tree: visible groups with visible types only, largest first', async () => {
  await seed();
  const r = await request(app).get('/api/public/categories/tree').expect(200);
  assert.deepStrictEqual(r.body.groups.map((g) => g.slug), ['supplements', 'kids-health']);
  const supp = r.body.groups[0];
  assert.strictEqual(supp.tier, 1);
  assert.deepStrictEqual(supp.types.map((t) => t.slug), ['protein', 'creatine']); // zinc (4) hidden
  assert.strictEqual(supp.types[0].productCount, 7);
  assert.strictEqual(supp.types[1].minPrice, 1000);
  assert.strictEqual(supp.productCount, 12);
  assert.strictEqual(r.body.groups[1].tier, 2);
  assert.deepStrictEqual(r.body.ungrouped, []);
});

test('GET /categories/:slug group: children with counts, from-price and top pick; top products; guides', async () => {
  await seed();
  const r = await request(app).get('/api/public/categories/supplements').expect(200);
  assert.strictEqual(r.body.category.kind, 'group');
  assert.strictEqual(r.body.category.tier, 1);
  assert.strictEqual(r.body.category.parent, null);
  assert.deepStrictEqual(r.body.children.map((c) => c.slug), ['protein', 'creatine']);
  assert.strictEqual(r.body.children[0].topPick.slug, 'whey-5'); // highest score
  assert.strictEqual(r.body.children[1].minPrice, 1000);
  assert.strictEqual(r.body.topProducts.length, 8);
  assert.ok(r.body.topProducts.every((p) => ['Protein', 'Creatine'].includes(p.category.name)));
  assert.deepStrictEqual(r.body.guides.map((g) => g.slug), ['protein-guide']);
});

test('GET /categories/:slug type: kind, parent; hidden type → 404; Tier 2 flagged', async () => {
  await seed();
  const t = await request(app).get('/api/public/categories/protein').expect(200);
  assert.strictEqual(t.body.category.kind, 'type');
  assert.deepStrictEqual(t.body.category.parent, { name: 'Supplements', slug: 'supplements', tier: 1 });
  assert.deepStrictEqual(t.body.children, []);
  await request(app).get('/api/public/categories/zinc').expect(404);
  await request(app).get('/api/public/categories/devices').expect(404); // group with no visible type
  await request(app).get('/api/public/categories/nope').expect(404);
  const k = await request(app).get('/api/public/categories/kids-multivitamin').expect(200);
  assert.strictEqual(k.body.category.tier, 2);
  const kg = await request(app).get('/api/public/categories/kids-health').expect(200);
  assert.strictEqual(kg.body.category.tier, 2);
});

test('group listing via /products?category=<group> covers visible child types only; hidden type lists nothing', async () => {
  await seed();
  const r = await request(app).get('/api/public/products?category=supplements').expect(200);
  assert.strictEqual(r.body.total, 12); // protein 7 + creatine 5, not zinc
  const z = await request(app).get('/api/public/products?category=zinc').expect(200);
  assert.strictEqual(z.body.total, 0);
});

test('sitemap data: no hidden types, no Tier 2, no thin products; /categories hides hidden ones', async () => {
  await seed();
  const r = await request(app).get('/api/public/sitemap-data').expect(200);
  const cats = r.body.categories.map((c) => c.slug).sort();
  assert.deepStrictEqual(cats, ['creatine', 'protein', 'supplements']);
  const prods = r.body.products.map((p) => p.slug);
  assert.ok(!prods.includes('thin'));
  assert.ok(!prods.some((s) => s.startsWith('kv-')));
  assert.ok(prods.includes('whey-0'));
  const list = await request(app).get('/api/public/categories').expect(200);
  const flat = list.body.items.flatMap((g) => [g.slug, ...g.children.map((c) => c.slug)]);
  assert.ok(!flat.includes('zinc'));
  assert.ok(!flat.includes('devices'));
});

test('categories never computed (no visible field) are still served', async () => {
  await Category.collection.insertOne({ name: 'Legacy', slug: 'legacy', active: true });
  await request(app).get('/api/public/categories/legacy').expect(200);
  const r = await request(app).get('/api/public/categories/tree').expect(200);
  assert.deepStrictEqual(r.body.ungrouped.map((t) => t.slug), ['legacy']);
});

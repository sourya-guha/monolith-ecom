const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const db = require('./helpers/db');
const app = require('../server');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const Article = require('../models/Article');
const { recomputeProduct } = require('../services/pricing');

before(async () => { await db.setup(); await Product.init(); });
after(db.teardown);
beforeEach(db.clear);

async function seed() {
  const cat = await Category.create({
    name: 'Protein', slug: 'protein',
    specFields: [{ key: 'proteinPerServingG', label: 'Protein', type: 'number', unit: 'g', filterable: true }],
    valueMetric: { key: 'pricePerServing', label: '₹/serving' },
  });
  const s1 = await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 1, accessStatus: 'open' } });
  const s2 = await Store.create({ name: 'HK', slug: 'hk', domain: 'hk.com', cuelinks: { campaignId: 2, accessStatus: 'open' } });
  const mk = async (title, brand, protein, score, prices, status = 'published') => {
    const p = await Product.create({
      title, slug: title.toLowerCase().replace(/ /g, '-'), brand, categoryId: cat._id, status, publishedAt: new Date(),
      specs: { proteinPerServingG: protein }, sanaviaScore: score, supplement: { servingsPerPack: 30 },
    });
    for (const [store, price] of prices) {
      await Offer.create({ productId: p._id, storeId: store._id, storeUrl: 'https://x.com/p', price, mrp: price + 500, status: 'active' });
    }
    await recomputeProduct(p._id);
    return p;
  };
  const a = await mk('Whey A', 'Alpha', 24, 80, [[s1, 2000], [s2, 1800]]);
  const b = await mk('Whey B', 'Beta', 18, 90, [[s1, 3000]]);
  const c = await mk('Whey C', 'Alpha', 30, 70, [[s2, 1900]]);
  const d = await mk('Draft D', 'Alpha', 30, 99, [[s1, 100]], 'draft');
  return { cat, s1, s2, a, b, c, d };
}

test('list: only published, filters combine, sort, facets', async () => {
  await seed();
  let r = await request(app).get('/api/public/products');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.total, 3);
  assert.deepStrictEqual(r.body.items.map((i) => i.slug), ['whey-b', 'whey-a', 'whey-c']);
  const a = r.body.items.find((i) => i.slug === 'whey-a');
  assert.strictEqual(a.lowestPrice, 1800);
  assert.strictEqual(a.store.slug, 'hk');
  assert.match(a.goUrl, /^\/go\/[a-f0-9]{24}$/);
  assert.strictEqual(a.keySpecs[0].key, 'proteinPerServingG');
  assert.deepStrictEqual(r.body.facets.brands, [{ name: 'Alpha', count: 2 }, { name: 'Beta', count: 1 }]);
  assert.deepStrictEqual(r.body.facets.priceRange, { min: 1800, max: 3000 });

  r = await request(app).get('/api/public/products?category=protein&maxPrice=2500&spec.proteinPerServingG=min:20&sort=price_asc');
  assert.deepStrictEqual(r.body.items.map((i) => i.slug), ['whey-a', 'whey-c']);

  r = await request(app).get('/api/public/products?spec.proteinPerServingG=min:20,max:26');
  assert.deepStrictEqual(r.body.items.map((i) => i.slug), ['whey-a']);

  r = await request(app).get('/api/public/stores');
  assert.deepStrictEqual(r.body.items.map((i) => i.slug), ['hk', 'mb']);

  r = await request(app).get('/api/public/products?store=mb&brand=Alpha');
  assert.deepStrictEqual(r.body.items.map((i) => i.slug), ['whey-a']);

  r = await request(app).get('/api/public/products?sort=value');
  assert.strictEqual(r.body.items[0].slug, 'whey-a'); // 1800/30 = 60
  r = await request(app).get('/api/public/products?category=nope');
  assert.strictEqual(r.body.total, 0);
  r = await request(app).get('/api/public/products?q=Whey&inStock=true');
  assert.strictEqual(r.body.total, 3);
});

test('detail: offers sorted with isLowest, similar, draft 404, history', async () => {
  const { a } = await seed();
  const r = await request(app).get('/api/public/products/whey-a');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.offers.map((o) => o.price), [1800, 2000]);
  assert.deepStrictEqual(r.body.offers.map((o) => o.isLowest), [true, false]);
  assert.strictEqual(r.body.offers[0].store.slug, 'hk');
  assert.ok(r.body.offers[0].goUrl.startsWith('/go/'));
  assert.deepStrictEqual(r.body.similar.map((s) => s.slug), ['whey-c']); // B is 3000 > +30%
  assert.strictEqual((await request(app).get('/api/public/products/draft-d')).status, 404);
  const h = await request(app).get('/api/public/products/whey-a/price-history');
  assert.strictEqual(h.status, 200);
  assert.ok(Array.isArray(h.body.points));
  assert.ok(a);
});

test('compare, categories, articles, sitemap', async () => {
  const { a, b, cat } = await seed();
  let r = await request(app).get(`/api/public/compare?ids=${a._id},whey-b`);
  assert.strictEqual(r.body.items.length, 2);
  assert.strictEqual((await request(app).get('/api/public/compare')).status, 400);
  r = await request(app).get('/api/public/categories');
  assert.strictEqual(r.body.items[0].slug, 'protein');
  await Article.create({ title: 'T', slug: 't', status: 'published', publishedAt: new Date(), productIds: [b._id], categoryId: cat._id });
  await Article.create({ title: 'D', slug: 'd' });
  r = await request(app).get('/api/public/articles');
  assert.strictEqual(r.body.total, 1);
  r = await request(app).get('/api/public/articles/t');
  assert.strictEqual(r.body.products.length, 1);
  assert.strictEqual((await request(app).get('/api/public/articles/d')).status, 404);
  r = await request(app).get('/api/public/sitemap-data');
  assert.strictEqual(r.body.products.length, 3);
});

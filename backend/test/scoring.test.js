const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const Category = require('../models/Category');
const Product = require('../models/Product');
const { percentile, sanaviaScore, recomputeCategoryScores } = require('../services/scoring');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

test('percentile: ends, ties, single value', () => {
  assert.strictEqual(percentile([10, 20, 30], 10), 0);
  assert.strictEqual(percentile([10, 20, 30], 30), 100);
  assert.strictEqual(percentile([10, 20, 30], 20), 50);
  assert.strictEqual(percentile([1, 2, 2, 3], 2), 50); // ties share the average rank
  assert.strictEqual(percentile([5, 5, 5], 5), 50);
  assert.strictEqual(percentile([7], 7), 50);
  assert.strictEqual(percentile([], 7), null);
});

test('sanaviaScore skips missing sub-scores', () => {
  const cfg = [{ key: 'a', weight: 3 }, { key: 'b', weight: 1 }, { key: 'c', weight: 2 }];
  assert.strictEqual(sanaviaScore(cfg, { a: 80, b: 40 }), 70);
  assert.strictEqual(sanaviaScore(cfg, new Map([['c', 55]])), 55);
  assert.strictEqual(sanaviaScore(cfg, {}), null);
});

test('recomputeCategoryScores on a 5-product fixture', async () => {
  const cat = await Category.create({
    name: 'Protein', slug: 'protein', valueMetric: { key: 'pricePerGramProtein' },
    specFields: [
      { key: 'proteinPerServingG', label: 'Protein', type: 'number', compareBetter: 'high' },
      { key: 'sugarG', label: 'Sugar', type: 'number', compareBetter: 'low' },
    ],
    scoreConfig: [
      { key: 'protein', label: 'Protein', weight: 3, source: 'computed' }, // prefix -> proteinPerServingG
      { key: 'sugar', label: 'Sugar', weight: 1, source: 'computed', specKey: 'sugarG' },
      { key: 'taste', label: 'Taste', weight: 2, source: 'manual' },
      { key: 'value', label: 'Value', weight: 3, source: 'computed' },
    ],
  });
  const mk = (slug, protein, sugar, vm, extra = {}) => Product.create({
    title: slug, slug, categoryId: cat._id, status: 'published', valueMetric: vm,
    specs: { proteinPerServingG: protein, ...(sugar != null ? { sugarG: sugar } : {}) }, ...extra,
  });
  const a = await mk('a', 20, 1, 2.0, { scores: { taste: 90 } });
  const b = await mk('b', 24, 3, 1.5);
  const c = await mk('c', 24, 5, 3.0, { scores: { taste: 40 } });
  const d = await mk('d', 30, null, null);
  const e = await mk('e', 18, 2, 2.5);
  const draft = await mk('draft', 99, 0, 0.1, { status: 'draft' }); // excluded

  assert.strictEqual(await recomputeCategoryScores(cat._id), 5);
  const get = async (p) => (await Product.findById(p._id)).toObject({ flattenMaps: true });
  const [A, B, C, D, E, X] = await Promise.all([a, b, c, d, e, draft].map(get));

  // protein: values [20,24,24,30,18] -> ranks 18=0, 20=25, 24=62.5 (tie), 30=100
  assert.strictEqual(A.scores.protein, 25);
  assert.strictEqual(B.scores.protein, 63);
  assert.strictEqual(C.scores.protein, 63);
  assert.strictEqual(D.scores.protein, 100);
  assert.strictEqual(E.scores.protein, 0);
  // sugar (low better) over [1,3,5,2]: a=100, e=67, b=33, c=0; d has none
  assert.strictEqual(A.scores.sugar, 100);
  assert.strictEqual(E.scores.sugar, 67);
  assert.strictEqual(C.scores.sugar, 0);
  assert.strictEqual(D.scores.sugar, undefined);
  // value = 100 - percentile(valueMetric) over [2,1.5,3,2.5]
  assert.strictEqual(B.scores.value, 100);
  assert.strictEqual(A.scores.value, 67);
  assert.strictEqual(C.scores.value, 0);
  assert.strictEqual(D.scores.value, undefined);
  // manual scores are kept
  assert.strictEqual(A.scores.taste, 90);
  // sanavia: A = (3*25 + 1*100 + 2*90 + 3*67) / 9 = 61.78 -> 62
  assert.strictEqual(A.sanaviaScore, 62);
  // D only has protein -> 100
  assert.strictEqual(D.sanaviaScore, 100);
  // C = (3*63 + 0 + 2*40 + 0) / 9 = 29.9 -> 30
  assert.strictEqual(C.sanaviaScore, 30);
  assert.strictEqual(X.sanaviaScore, undefined);
});

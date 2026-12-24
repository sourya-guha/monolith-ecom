// T10.3: scoring methods (FR-53), coverage rule (FR-54), approved-only (FR-52). Plain objects unless noted.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const Category = require('../models/Category');
const Product = require('../models/Product');
const {
  scoreProduct, methodScore, targetScore, scoringAllowed, recomputeCategoryScores,
} = require('../services/scoring');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

const prod = (id, specs = {}, extra = {}) => ({ _id: id, specs, ...extra });

test('percentile: higher is better by default, params.better=low inverts', () => {
  assert.strictEqual(methodScore('percentile', 30, [10, 20, 30]), 100);
  assert.strictEqual(methodScore('percentile', 10, [10, 20, 30]), 0);
  assert.strictEqual(methodScore('percentile', 10, [10, 20, 30], { better: 'low' }), 100);
});

test('value: cheapest per unit scores 100', () => {
  assert.strictEqual(methodScore('value', 1.5, [1.5, 2, 3]), 100);
  assert.strictEqual(methodScore('value', 3, [1.5, 2, 3]), 0);
});

test('lookup: table hit, default, and miss', () => {
  const params = { table: { casein: 100, pea: 62 }, default: 40 };
  assert.strictEqual(methodScore('lookup', 'pea', [], params), 62);
  assert.strictEqual(methodScore('lookup', 'hemp', [], params), 40);
  assert.strictEqual(methodScore('lookup', 'hemp', [], { table: { pea: 62 } }), null);
});

test('bool: yes 100, no 0, strings understood', () => {
  assert.strictEqual(methodScore('bool', true, []), 100);
  assert.strictEqual(methodScore('bool', false, []), 0);
  assert.strictEqual(methodScore('bool', 'yes', []), 100);
  assert.strictEqual(methodScore('bool', 'no', []), 0);
});

test('target: inside range, below, between range and safe limit, above the limit', () => {
  const p = { lo: 600, hi: 1000, upper: 4000 };
  assert.strictEqual(targetScore(800, p), 100);
  assert.strictEqual(targetScore(0, p), 50);
  assert.strictEqual(targetScore(300, p), 75);
  assert.strictEqual(targetScore(2500, p), 75);
  assert.strictEqual(targetScore(4000, p), 50);
  assert.strictEqual(targetScore(4001, p), 20);
  assert.strictEqual(targetScore(800, {}), null);
});

test('manual: the admin sub-score is used as is', () => {
  const cat = { scoring: { status: 'approved' }, scoreConfig: [{ key: 'taste', label: 'T', method: 'manual', weight: 1 }] };
  const p = prod('a', {}, { scores: { taste: 72 } });
  assert.strictEqual(scoreProduct(cat, p, [p]).sanaviaScore, 72);
});

test('bool from verifications: a registry listing counts as yes, missingAs fills the rest', () => {
  const sc = { key: 'tested', label: 'Tested', method: 'bool', weight: 1, params: { verifiedBy: ['nsf', 'informed-sport'], missingAs: false } };
  const cat = { scoring: { status: 'approved' }, scoreConfig: [sc] };
  const listed = prod('a', {}, { verifications: [{ registry: 'nsf', status: 'listed' }] });
  const failed = prod('b', {}, { verifications: [{ registry: 'nsf', status: 'failed' }] });
  const none = prod('c');
  assert.strictEqual(scoreProduct(cat, listed, [listed]).scores.tested, 100);
  assert.strictEqual(scoreProduct(cat, failed, [failed]).scores.tested, 0);
  assert.strictEqual(scoreProduct(cat, none, [none]).scores.tested, 0);
});

// Weights 69 + 31 = 100: covering only the first factor is 0.69, both 1.0; 70 + 30 → 0.70.
const coverageCat = (wa, wb) => ({
  scoring: { status: 'approved' },
  scoreConfig: [
    { key: 'a', label: 'A', method: 'lookup', specKey: 'src', weight: wa, params: { table: { x: 80 } } },
    { key: 'b', label: 'B', method: 'bool', specKey: 'flag', weight: wb },
  ],
});

test('coverage boundary: 0.69 → null, 0.70 → score', () => {
  const p = prod('a', { src: 'x' });
  const low = scoreProduct(coverageCat(69, 31), p, [p]);
  assert.strictEqual(Math.round(low.coverage * 100), 69);
  assert.strictEqual(low.sanaviaScore, null);
  assert.deepStrictEqual(low.missing, ['b']);
  const ok = scoreProduct(coverageCat(70, 30), p, [p]);
  assert.strictEqual(ok.coverage, 0.7);
  assert.strictEqual(ok.sanaviaScore, 80);
});

test('scoringAllowed: approved yes, draft no, v1 config without a sheet keeps its score', () => {
  const v2 = [{ key: 'a', method: 'lookup' }];
  const v1 = [{ key: 'value', source: 'computed' }];
  assert.strictEqual(scoringAllowed({ scoring: { status: 'approved' }, scoreConfig: v2 }), true);
  assert.strictEqual(scoringAllowed({ scoring: { status: 'draft' }, scoreConfig: v2 }), false);
  assert.strictEqual(scoringAllowed({ scoring: { status: 'none' }, scoreConfig: v2 }), false);
  assert.strictEqual(scoringAllowed({ scoreConfig: v2 }), false);
  assert.strictEqual(scoringAllowed({ scoreConfig: v1 }), true);
  assert.strictEqual(scoringAllowed({ scoring: { status: 'none' }, scoreConfig: v1 }), true);
  assert.strictEqual(scoringAllowed({ scoring: { status: 'draft' }, scoreConfig: v1 }), false);
});

test('protein-like sheet on plain objects: value + lookup + percentile + bool', () => {
  const cat = {
    scoring: { status: 'approved' },
    scoreConfig: [
      { key: 'value', label: 'Value', method: 'value', weight: 30 },
      { key: 'quality', label: 'Quality', method: 'lookup', specKey: 'proteinSource', weight: 20, params: { table: { 'whey-blend': 85, pea: 62 } } },
      { key: 'density', label: 'Density', method: 'percentile', specKey: 'proteinPer100g', weight: 15 },
      { key: 'tested', label: 'Tested', method: 'bool', weight: 25, params: { verifiedBy: ['nsf'], missingAs: false } },
      { key: 'sugar', label: 'No added sugar', method: 'bool', specKey: 'noAddedSugar', weight: 10 },
    ],
  };
  const a = prod('a', { proteinSource: 'whey-blend', proteinPer100g: 78, noAddedSugar: true }, { valueMetric: 2.0, verifications: [{ registry: 'nsf', status: 'listed' }] });
  const b = prod('b', { proteinSource: 'pea', proteinPer100g: 70 }, { valueMetric: 1.5 });
  const peers = [a, b];
  const A = scoreProduct(cat, a, peers);
  const B = scoreProduct(cat, b, peers);
  assert.deepStrictEqual(A.scores, { value: 0, quality: 85, density: 100, tested: 100, sugar: 100 });
  assert.strictEqual(A.sanaviaScore, Math.round((0 * 30 + 85 * 20 + 100 * 15 + 100 * 25 + 100 * 10) / 100));
  assert.deepStrictEqual(B.missing, ['sugar']);
  assert.strictEqual(B.coverage, 0.9);
  assert.strictEqual(B.sanaviaScore, Math.round((100 * 30 + 62 * 20 + 0 * 15 + 0 * 25) / 90));
});

test('v1 entries inside a v2 category: computed value → value, computed spec → percentile', () => {
  const cat = {
    scoring: { status: 'approved' },
    specFields: [{ key: 'proteinPerServingG', label: 'P', type: 'number', compareBetter: 'high' }],
    scoreConfig: [
      { key: 'protein', label: 'P', source: 'computed', weight: 1 },
      { key: 'value', label: 'V', source: 'computed', weight: 1 },
      { key: 'x', label: 'X', method: 'bool', specKey: 'x', weight: 0 },
    ],
  };
  const a = prod('a', { proteinPerServingG: 20 }, { valueMetric: 3 });
  const b = prod('b', { proteinPerServingG: 30 }, { valueMetric: 2 });
  assert.deepStrictEqual(scoreProduct(cat, b, [a, b]).scores, { protein: 100, value: 100 });
});

test('recompute (memory DB): draft sheet → no score but coverage saved; approved → score', async () => {
  const cat = await Category.create({
    name: 'Protein', slug: 'protein',
    scoreConfig: [
      { key: 'quality', label: 'Quality', method: 'lookup', specKey: 'proteinSource', weight: 70, params: { table: { pea: 62 } } },
      { key: 'taste', label: 'Taste', method: 'manual', weight: 30 },
    ],
  });
  // `scoring` belongs to Agent B's schema; set it directly on the collection to stay independent of it.
  await Category.collection.updateOne({ _id: cat._id }, { $set: { scoring: { status: 'draft' } } });
  const p = await Product.create({ title: 'P', slug: 'p', categoryId: cat._id, status: 'published', specs: { proteinSource: 'pea' }, scores: { taste: 50 } });
  await recomputeCategoryScores(cat._id);
  let got = await Product.findById(p._id);
  assert.strictEqual(got.sanaviaScore, null);
  assert.strictEqual(got.scoreCoverage, 1);
  assert.strictEqual(got.scores.get('quality'), 62);
  assert.strictEqual(got.scores.get('taste'), 50); // manual kept

  await Category.collection.updateOne({ _id: cat._id }, { $set: { scoring: { status: 'approved' } } });
  await recomputeCategoryScores(cat._id);
  got = await Product.findById(p._id);
  assert.strictEqual(got.sanaviaScore, Math.round((62 * 70 + 50 * 30) / 100));
});

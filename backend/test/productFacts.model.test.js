// T10.1 (model part): Product fact fields. FR-50: store text is never a field, only its hash.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Product = require('../models/Product');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

const base = () => ({ title: 'P', slug: 'p', categoryId: new mongoose.Types.ObjectId() });

test('factSources, verifications, sourceHash and scoreCoverage save and load', async () => {
  const p = await Product.create({
    ...base(),
    sourceHash: 'a'.repeat(40),
    factSources: { proteinPerServingG: { level: 'L', url: 'https://store.example/products/x' } },
    verifications: [{ registry: 'nsf', status: 'listed', url: 'https://www.nsfsport.com/x' }],
    scoreCoverage: 0.85,
  });
  const got = (await Product.findById(p._id)).toObject({ flattenMaps: true });
  assert.strictEqual(got.sourceHash, 'a'.repeat(40));
  assert.strictEqual(got.factSources.proteinPerServingG.level, 'L');
  assert.ok(got.factSources.proteinPerServingG.at instanceof Date);
  assert.strictEqual(got.verifications[0].registry, 'nsf');
  assert.ok(got.verifications[0].checkedAt instanceof Date);
  assert.strictEqual(got.scoreCoverage, 0.85);
});

test('existing products stay valid without the new fields', async () => {
  const p = await Product.create(base());
  assert.strictEqual(p.sourceHash, undefined);
  assert.strictEqual(p.factSources.size, 0);
  assert.deepStrictEqual(p.verifications.toObject(), []);
});

test('bad fact level and bad registry are rejected', async () => {
  await assert.rejects(Product.create({ ...base(), factSources: { x: { level: 'store' } } }), /level/);
  await assert.rejects(
    Product.create({ ...base(), slug: 'p2', verifications: [{ registry: 'amazon', status: 'listed' }] }),
    /registry/,
  );
});

test('no schema path is meant to hold store text', () => {
  const paths = Object.keys(Product.schema.paths);
  for (const bad of ['bodyHtml', 'body_html', 'storeText', 'storeDescription', 'sourceText', 'rawHtml']) {
    assert.ok(!paths.includes(bad), `unexpected path ${bad}`);
  }
});

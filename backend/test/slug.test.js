const { test } = require('node:test');
const assert = require('node:assert');
const { slugify, uniqueSlug } = require('../services/slug');

test('slugify basics', () => {
  assert.strictEqual(slugify('  MuscleBlaze Whey -- 1kg!! '), 'muscleblaze-whey-1kg');
  assert.strictEqual(slugify('Best under ₹2,000'), 'best-under-rs-2-000');
  assert.strictEqual(slugify('Omega‑3 & Café'), 'omega-3-and-cafe');
  assert.strictEqual(slugify('---'), '');
});

test('uniqueSlug appends -2, -3', async () => {
  const taken = new Set(['whey', 'whey-2']);
  assert.strictEqual(await uniqueSlug('Whey', async (s) => taken.has(s)), 'whey-3');
  assert.strictEqual(await uniqueSlug('Fresh', async (s) => taken.has(s)), 'fresh');
  assert.strictEqual(await uniqueSlug('!!!', async () => false), 'item');
});

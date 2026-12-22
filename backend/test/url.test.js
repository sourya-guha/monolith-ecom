const { test } = require('node:test');
const assert = require('node:assert');
const { normaliseStoreUrl, hostToDomain, domainCandidates } = require('../services/url');

test('normaliseStoreUrl strips tracking params and hash', () => {
  assert.strictEqual(
    normaliseStoreUrl('https://www.amazon.in/dp/B0X?utm_source=a&fbclid=1&gclid=2&th=1#reviews'),
    'https://www.amazon.in/dp/B0X?th=1');
  assert.strictEqual(normaliseStoreUrl('https://x.com/p?utm_medium=z'), 'https://x.com/p');
});

test('hostToDomain', () => {
  assert.strictEqual(hostToDomain('https://www.amazon.in/dp/1'), 'amazon.in');
  assert.strictEqual(hostToDomain('m.muscleblaze.com'), 'muscleblaze.com');
  assert.strictEqual(hostToDomain('https://m.muscleblaze.com/x'), 'muscleblaze.com');
});

test('domainCandidates falls back to parent domain', () => {
  assert.deepStrictEqual(domainCandidates('https://shop.x.com/p'), ['shop.x.com', 'x.com']);
  assert.deepStrictEqual(domainCandidates('https://www.amazon.in/p'), ['amazon.in']);
  assert.deepStrictEqual(domainCandidates('a.b.x.co.in'), ['a.b.x.co.in', 'x.co.in']);
});

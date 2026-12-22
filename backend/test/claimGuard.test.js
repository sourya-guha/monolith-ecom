const { test } = require('node:test');
const assert = require('node:assert');
const { flaggedWords } = require('../services/claimGuard');

test('flags claim words', () => {
  assert.deepStrictEqual(flaggedWords('This will CURE acne and heal skin. Guaranteed? We guarantee it.'),
    ['cure', 'heal', 'guaranteed', 'guarantee']);
  assert.deepStrictEqual(flaggedWords('Helps prevent colds; treatment of pain'), ['prevent', 'treatment']);
});

test('clean text and lookalikes pass', () => {
  assert.deepStrictEqual(flaggedWords('25g protein, FSSAI licensed, healthy, secure, treaty'), []);
  assert.deepStrictEqual(flaggedWords(''), []);
  assert.deepStrictEqual(flaggedWords(null), []);
});

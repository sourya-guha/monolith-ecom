const { test, afterEach } = require('node:test');
const assert = require('node:assert');
const { revalidateFrontend } = require('../services/revalidate');

const saved = { secret: process.env.REVALIDATE_SECRET, url: process.env.FRONTEND_URL, fetch: global.fetch };
afterEach(() => {
  if (saved.secret === undefined) delete process.env.REVALIDATE_SECRET; else process.env.REVALIDATE_SECRET = saved.secret;
  if (saved.url === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = saved.url;
  global.fetch = saved.fetch;
});

test('posts paths with the secret header when configured', async () => {
  process.env.REVALIDATE_SECRET = 's3cret';
  process.env.FRONTEND_URL = 'https://sanavia.example/';
  const calls = [];
  global.fetch = (url, opts) => { calls.push({ url, opts }); return Promise.resolve({ ok: true, status: 200 }); };
  assert.strictEqual(revalidateFrontend(['/', '/p/whey-a', '/p/whey-a', 'bad']), true);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, 'https://sanavia.example/api/revalidate');
  assert.strictEqual(calls[0].opts.headers['x-revalidate-secret'], 's3cret');
  assert.deepStrictEqual(JSON.parse(calls[0].opts.body), { paths: ['/', '/p/whey-a'] });
});

test('does nothing without a secret, and swallows fetch errors', async () => {
  delete process.env.REVALIDATE_SECRET;
  process.env.FRONTEND_URL = 'https://sanavia.example';
  let called = 0;
  global.fetch = () => { called++; return Promise.reject(new Error('down')); };
  assert.strictEqual(revalidateFrontend(['/']), false);
  assert.strictEqual(called, 0);
  process.env.REVALIDATE_SECRET = 'x';
  assert.strictEqual(revalidateFrontend(['/']), true);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(called, 1);
});

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

process.env.CUELINKS_API_KEY = 'secret-test-key';
const cl = require('../services/cuelinks');
cl._opts.backoffMs = 1;
delete process.env.CUELINKS_CHANNEL_ID; // a value from the local .env must not leak into request bodies

const realFetch = global.fetch;
let calls;
const resp = (status, json) => ({ ok: status < 400, status, json: async () => json, text: async () => JSON.stringify(json) });
beforeEach(() => { calls = []; });
afterEach(() => { global.fetch = realFetch; });
const stub = (...responses) => {
  global.fetch = async (url, init) => { calls.push({ url, init }); return responses[calls.length - 1] ?? responses.at(-1); };
};

test('ping sends Token header, no Bearer', async () => {
  stub(resp(200, { status: 'ok' }));
  assert.deepStrictEqual(await cl.ping(), { status: 'ok' });
  assert.strictEqual(calls[0].init.headers.Authorization, 'Token secret-test-key');
  assert.strictEqual(calls[0].url, 'https://developers.cuelinks.com/pub_api/v3/ping');
});

test('retries 429 then succeeds', async () => {
  stub(resp(429, {}), resp(503, {}), resp(200, { data: [], meta: {} }));
  await cl.listCampaigns({ page: 2 });
  assert.strictEqual(calls.length, 3);
  assert.match(calls[0].url, /country_id=252/);
  assert.match(calls[0].url, /page=2/);
});

test('gives up after 3 tries; error has no key', async () => {
  stub(resp(500, { error: 'boom' }));
  await assert.rejects(cl.ping(), (e) => {
    assert.strictEqual(e.status, 500);
    assert.ok(!e.message.includes('secret-test-key'));
    return true;
  });
  assert.strictEqual(calls.length, 3);
});

test('4xx is not retried', async () => {
  stub(resp(401, { error: 'bad' }));
  await assert.rejects(cl.ping(), { status: 401 });
  assert.strictEqual(calls.length, 1);
});

test('convertLink maps response', async () => {
  stub(resp(200, { data: { tracking_url: 'https://linksredirect.com/?x', short_url: 's', affiliated: true, campaign: { id: 1 } } }));
  const r = await cl.convertLink('https://a.com/p', { subid: 'abc' });
  assert.deepStrictEqual(r, { trackingUrl: 'https://linksredirect.com/?x', shortUrl: 's', affiliated: true, campaign: { id: 1 } });
  assert.deepStrictEqual(JSON.parse(calls[0].init.body), { url: 'https://a.com/p', subid: 'abc' });
  assert.strictEqual(calls[0].init.method, 'POST');
});

test('convertLink sends channel_id when CUELINKS_CHANNEL_ID is set', async () => {
  const saved = process.env.CUELINKS_CHANNEL_ID;
  try {
    process.env.CUELINKS_CHANNEL_ID = ' 344872 ';
    stub(resp(200, { data: { tracking_url: 'https://linksredirect.com/?cid=344872', affiliated: true } }));
    await cl.convertLink('https://a.com/p');
    assert.deepStrictEqual(JSON.parse(calls[0].init.body), { url: 'https://a.com/p', channel_id: 344872 });

    process.env.CUELINKS_CHANNEL_ID = 'not-a-number';
    await cl.convertLink('https://a.com/p');
    assert.deepStrictEqual(JSON.parse(calls[1].init.body), { url: 'https://a.com/p' });
  } finally {
    if (saved === undefined) delete process.env.CUELINKS_CHANNEL_ID; else process.env.CUELINKS_CHANNEL_ID = saved;
  }
});

test('convertLink not affiliated', async () => {
  stub(resp(200, { data: { tracking_url: 'https://a.com/p', affiliated: false } }));
  assert.strictEqual((await cl.convertLink('https://a.com/p')).affiliated, false);
});

test('transactions and requestAccess', async () => {
  stub(resp(200, { data: [] }));
  await cl.listTransactions({ updatedSince: '2026-01-01', page: 3 });
  assert.match(calls[0].url, /updated_since=2026-01-01/);
  await cl.requestAccess(77);
  assert.match(calls[1].url, /\/campaigns\/77\/request_access$/);
  assert.strictEqual(calls[1].init.method, 'POST');
});

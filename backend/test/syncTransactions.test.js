const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const cuelinks = require('../services/cuelinks');
const { syncTransactions, CURSOR_KEY } = require('../cron/jobs/syncTransactions');
const Conversion = require('../models/Conversion');
const Click = require('../models/Click');
const Store = require('../models/Store');
const SyncState = require('../models/SyncState');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

test('empty run does nothing and stores a cursor', async () => {
  const calls = [];
  cuelinks.listTransactions = async (a) => { calls.push(a); return { data: [], meta: {} }; };
  const r = await syncTransactions();
  assert.strictEqual(r.ran, true);
  assert.strictEqual(r.result.fetched, 0);
  assert.strictEqual(await Conversion.countDocuments(), 0);
  const cursor = await SyncState.findOne({ key: CURSOR_KEY });
  assert.ok(cursor.value);
  await syncTransactions();
  assert.strictEqual(calls[1].updatedSince, new Date(cursor.value).toISOString().slice(0, 10));
});

test('transactions upsert, link to Click by ObjectId subId, paging, idempotent', async () => {
  const store = await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com', cuelinks: { campaignId: 11, accessStatus: 'open' } });
  const clickId = new mongoose.Types.ObjectId();
  await Click.create({ _id: clickId, offerId: new mongoose.Types.ObjectId(), productId: new mongoose.Types.ObjectId(), storeId: store._id });
  const pages = [
    [{ id: 'T1', campaign_id: 11, sub_id: String(clickId), status: 'pending', sale_amount: '1,999.50', commission: '100', transaction_date: '2026-12-01T10:00:00Z' }],
    [{ id: 'T2', campaign_id: 999, sub_id: 'not-an-id', status: 'confirmed', sale_amount: 500, commission: 25 }, { nope: true }],
  ];
  cuelinks.listTransactions = async ({ page }) => ({ data: pages[page - 1], meta: { next_page: page < pages.length ? page + 1 : null } });
  let s = (await syncTransactions()).result;
  assert.deepStrictEqual([s.fetched, s.created, s.linkedToClick, s.skipped], [3, 2, 1, 1]);
  const t1 = await Conversion.findOne({ cuelinksTxnId: 'T1' });
  assert.strictEqual(String(t1.clickId), String(clickId));
  assert.strictEqual(String(t1.storeId), String(store._id));
  assert.strictEqual(t1.saleAmount, 1999.5);
  assert.strictEqual(t1.commission, 100);
  const t2 = await Conversion.findOne({ cuelinksTxnId: 'T2' });
  assert.strictEqual(t2.clickId, undefined);
  assert.strictEqual(t2.subId, 'not-an-id');

  pages[0][0].status = 'confirmed';
  s = (await syncTransactions()).result;
  assert.strictEqual(s.created, 0);
  assert.strictEqual(await Conversion.countDocuments(), 2);
  assert.strictEqual((await Conversion.findOne({ cuelinksTxnId: 'T1' })).status, 'confirmed');
});

test('a failing page aborts without moving the cursor', async () => {
  cuelinks.listTransactions = async () => { throw new Error('boom'); };
  await assert.rejects(syncTransactions(), /boom/);
  assert.strictEqual(await SyncState.countDocuments(), 0);
});

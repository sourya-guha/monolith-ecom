const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Store = require('../models/Store');

const oid = () => new mongoose.Types.ObjectId();
const dup = /E11000|duplicate/;

before(async () => {
  await db.setup();
  await Store.syncIndexes();
});
after(db.teardown);

test('Store: unique domain, unique campaignId, linkable virtual', async () => {
  await Store.create({ name: 'A', slug: 'a', domain: 'a.com', cuelinks: { campaignId: 1, accessStatus: 'approved' } });
  await assert.rejects(Store.create({ name: 'B', slug: 'b', domain: 'a.com' }), dup);
  await assert.rejects(Store.create({ name: 'C', slug: 'c', domain: 'c.com', cuelinks: { campaignId: 1 } }), dup);
  // stores without campaignId may coexist
  await Store.create({ name: 'D', slug: 'd', domain: 'd.com' });
  await Store.create({ name: 'E', slug: 'e', domain: 'e.com' });
  const a = await Store.findOne({ domain: 'a.com' });
  assert.strictEqual(a.linkable, true);
  a.active = false;
  assert.strictEqual(a.linkable, false);
  assert.strictEqual((await Store.findOne({ domain: 'd.com' })).linkable, false);
});

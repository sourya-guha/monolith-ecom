const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Click = require('../models/Click');
const Conversion = require('../models/Conversion');

const oid = () => new mongoose.Types.ObjectId();
const dup = /E11000|duplicate/;

before(async () => {
  await db.setup();
  await Click.syncIndexes();
  await Conversion.syncIndexes();
});
after(db.teardown);

test('Click TTL index and Conversion unique txn id', async () => {
  const ci = (await Click.collection.indexes()).find((i) => i.name === 'createdAt_1');
  assert.strictEqual(ci.expireAfterSeconds, 400 * 86400);
  await Conversion.create({ cuelinksTxnId: 't1' });
  await assert.rejects(Conversion.create({ cuelinksTxnId: 't1' }), dup);
});

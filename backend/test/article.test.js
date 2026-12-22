const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const Article = require('../models/Article');

const oid = () => new mongoose.Types.ObjectId();
const dup = /E11000|duplicate/;

before(async () => {
  await db.setup();
  await Article.syncIndexes();
});
after(db.teardown);

test('Article: unique slug', async () => {
  await Article.create({ title: 'T', slug: 't' });
  await assert.rejects(Article.create({ title: 'U', slug: 't' }), dup);
});

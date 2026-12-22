const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const mongoose = require('mongoose');
const db = require('./helpers/db');
const { authed } = require('./helpers/auth');
const app = require('../server');
const Click = require('../models/Click');
const Conversion = require('../models/Conversion');
const Store = require('../models/Store');
const Product = require('../models/Product');

before(db.setup);
after(db.teardown);
beforeEach(db.clear);

test('summary matches manual counts', async () => {
  const oid = () => new mongoose.Types.ObjectId();
  const s1 = await Store.create({ name: 'MB', slug: 'mb', domain: 'mb.com' });
  const s2 = await Store.create({ name: 'HK', slug: 'hk', domain: 'hk.com' });
  const p1 = await Product.create({ title: 'P1', slug: 'p1', categoryId: oid() });
  const p2 = await Product.create({ title: 'P2', slug: 'p2', categoryId: oid() });
  const at = (iso) => new Date(iso);
  const click = (store, product, iso, extra = {}) => Click.create({ offerId: oid(), productId: product._id, storeId: store._id, createdAt: at(iso), ...extra });
  await click(s1, p1, '2026-12-10T10:00:00Z');
  await click(s1, p1, '2026-12-10T11:00:00Z');
  await click(s1, p2, '2026-12-11T10:00:00Z');
  await click(s2, p2, '2026-12-11T10:00:00Z');
  await click(s2, p2, '2026-12-11T10:00:00Z', { isBot: true });
  await click(s2, p2, '2026-11-01T10:00:00Z'); // outside range
  await Conversion.create({ cuelinksTxnId: 'a', storeId: s1._id, status: 'confirmed', commission: 100, saleAmount: 1000, transactionDate: at('2026-12-10T12:00:00Z') });
  await Conversion.create({ cuelinksTxnId: 'b', storeId: s1._id, status: 'pending', commission: 50.5, saleAmount: 500, transactionDate: at('2026-12-11T12:00:00Z') });
  await Conversion.create({ cuelinksTxnId: 'c', storeId: s2._id, status: 'rejected', commission: 70, saleAmount: 700, transactionDate: at('2026-12-11T12:00:00Z') });

  const r = await authed(request(app).get('/api/admin/analytics/summary?from=2026-12-01&to=2026-12-31'));
  assert.strictEqual(r.status, 200);
  const b = r.body;
  assert.strictEqual(b.totals.clicks, 4);
  assert.strictEqual(b.totals.conversions, 3);
  assert.strictEqual(b.totals.commission, 150.5);
  assert.strictEqual(b.totals.conversionRate, 75);
  assert.deepStrictEqual(b.clicksByDay, [{ date: '2026-12-10', clicks: 2 }, { date: '2026-12-11', clicks: 2 }]);
  const mb = b.byStore.find((s) => s.slug === 'mb');
  assert.deepStrictEqual([mb.clicks, mb.conversions, mb.commission, mb.epc, mb.conversionRate], [3, 2, 150.5, 50.17, 66.67]);
  const hk = b.byStore.find((s) => s.slug === 'hk');
  assert.deepStrictEqual([hk.clicks, hk.conversions, hk.commission], [1, 1, 0]);
  assert.deepStrictEqual(b.topProducts.map((p) => p.slug).sort(), ['p1', 'p2']);
  assert.strictEqual(b.topProducts.reduce((a, p) => a + p.clicks, 0), 4);
  assert.strictEqual(b.commissionByStatus.rejected.count, 1);

  assert.strictEqual((await authed(request(app).get('/api/admin/analytics/summary?from=bad'))).status, 400);
  assert.strictEqual((await request(app).get('/api/admin/analytics/summary')).status, 401);
});

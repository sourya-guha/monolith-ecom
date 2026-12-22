const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const db = require('./helpers/db');
const cuelinks = require('../services/cuelinks');
const Store = require('../models/Store');
const Offer = require('../models/Offer');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { syncCampaigns, cookieHours } = require('../cron/jobs/syncCampaigns');

const realList = cuelinks.listCampaigns;
before(async () => { await db.setup(); await Store.syncIndexes(); });
after(async () => { cuelinks.listCampaigns = realList; await db.teardown(); });
beforeEach(db.clear);

const camp = (id, domain, access_status, extra = {}) => ({
  id, name: domain.split('.')[0], domain, access_status, payout: '7.5', payout_type: 'Percentage',
  cookie_duration: '30 days', epc_7d: '1.2', epc_90d: '0.8', deeplink_allowed: true, sub_ids_allowed: true, ...extra,
});
const stubPages = (pages) => {
  cuelinks.listCampaigns = async ({ page }) => ({
    data: pages[page - 1],
    meta: { page, next_page: page < pages.length ? page + 1 : null },
  });
};

test('cookieHours parses Cuelinks strings', () => {
  assert.strictEqual(cookieHours('30 minutes'), 0.5);
  assert.strictEqual(cookieHours('30 days'), 720);
  assert.strictEqual(cookieHours('1 Hour'), 1);
  assert.strictEqual(cookieHours(''), undefined);
});

test('sync upserts stores, marks missing, deactivates offers of non-linkable stores', async () => {
  const gone = await Store.create({ name: 'Old', slug: 'old', domain: 'old.com', cuelinks: { campaignId: 999, accessStatus: 'open' } });
  const manual = await Store.create({ name: 'MB', slug: 'mb', domain: 'muscleblaze.com' }); // manual, gets campaign
  const cat = await Category.create({ name: 'P', slug: 'p' });
  const prod = await Product.create({ title: 'W', slug: 'w', categoryId: cat._id, status: 'published' });
  const mkOffer = (storeId, price) => Offer.create({ productId: prod._id, storeId, storeUrl: 'https://x.com/p', price, status: 'active' });

  stubPages([
    [camp(1, 'www.muscleblaze.com', 'open'), camp(2, 'healthkart.com', 'approved')],
    [camp(3, 'pending.com', 'pending'), camp(4, 'healthkart.com', 'open') /* domain conflict */],
  ]);
  const first = await syncCampaigns();
  assert.strictEqual(first.ran, true);
  const s = first.result;
  assert.strictEqual(s.campaigns, 4);
  assert.strictEqual(s.created, 2);
  assert.strictEqual(s.updated, 1);
  assert.strictEqual(s.conflicts.length, 1);
  assert.strictEqual(s.missing, 1);

  const mb = await Store.findById(manual._id);
  assert.strictEqual(mb.cuelinks.campaignId, 1);
  assert.strictEqual(mb.cuelinks.accessStatus, 'open');
  assert.strictEqual(mb.cuelinks.payout, 7.5);
  assert.strictEqual(mb.cuelinks.cookieDuration, 720);
  assert.strictEqual(mb.linkable, true);
  assert.strictEqual((await Store.findById(gone._id)).cuelinks.accessStatus, 'missing');
  assert.strictEqual((await Store.findOne({ domain: 'pending.com' })).cuelinks.accessStatus, 'pending');

  // Second run: pending store + missing store offers go inactive, linkable ones stay; product recomputed.
  const pending = await Store.findOne({ domain: 'pending.com' });
  const okOffer = await mkOffer(mb._id, 1200);
  const badOffer = await mkOffer(pending._id, 900);
  const goneOffer = await Offer.create({ productId: (await Product.create({ title: 'X', slug: 'x', categoryId: cat._id })).id, storeId: gone._id, storeUrl: 'https://old.com/x', price: 5, status: 'active' });
  const second = (await syncCampaigns()).result;
  assert.strictEqual(second.created, 0);
  assert.strictEqual(second.updated, 3);
  assert.strictEqual(second.offersDeactivated, 2);
  assert.strictEqual((await Offer.findById(okOffer._id)).status, 'active');
  assert.strictEqual((await Offer.findById(badOffer._id)).status, 'inactive');
  assert.strictEqual((await Offer.findById(goneOffer._id)).status, 'inactive');
  const p = await Product.findById(prod._id);
  assert.strictEqual(p.lowestPrice, 1200);
  assert.strictEqual(p.offerCount, 1);
  assert.strictEqual(await Store.countDocuments(), 4);
});

test('a failing page aborts before any write', async () => {
  cuelinks.listCampaigns = async ({ page }) => {
    if (page === 2) throw new Error('boom');
    return { data: [camp(1, 'a.com', 'open')], meta: { next_page: 2 } };
  };
  await assert.rejects(syncCampaigns(), /boom/);
  assert.strictEqual(await Store.countDocuments(), 0);
});

test('store becoming linkable again re-activates sync-deactivated offers only', async () => {
  const cat = await Category.create({ name: 'P', slug: 'p' });
  const store = await Store.create({ name: 'S', slug: 's', domain: 's.com', cuelinks: { campaignId: 7, accessStatus: 'open' } });
  const prod = await Product.create({ title: 'W', slug: 'w', categoryId: cat._id, status: 'published' });
  const prod2 = await Product.create({ title: 'W2', slug: 'w2', categoryId: cat._id, status: 'published' });
  const mk = (p, price) => Offer.create({ productId: p._id, storeId: store._id, storeUrl: 'https://s.com/p', affiliated: true, price, status: 'active' });
  const synced = await mk(prod, 500);
  const manual = await mk(prod2, 700);
  await Offer.updateOne({ _id: manual._id }, { status: 'inactive', inactiveReason: 'manual' });

  stubPages([[camp(7, 's.com', 'pending')]]);
  assert.strictEqual((await syncCampaigns()).result.offersDeactivated, 1);
  const off = await Offer.findById(synced._id);
  assert.strictEqual(off.status, 'inactive');
  assert.strictEqual(off.inactiveReason, 'store');
  assert.strictEqual((await Product.findById(prod._id)).lowestPrice, null);

  stubPages([[camp(7, 's.com', 'approved')]]);
  const r = (await syncCampaigns()).result;
  assert.strictEqual(r.offersReactivated, 1);
  assert.strictEqual((await Offer.findById(synced._id)).status, 'active');
  assert.strictEqual((await Offer.findById(manual._id)).status, 'inactive');
  assert.strictEqual((await Product.findById(prod._id)).lowestPrice, 500);
});

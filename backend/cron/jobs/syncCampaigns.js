// W3: daily Cuelinks campaign sync -> Store rows; offers of non-linkable stores go inactive
// (inactiveReason:'store') and come back when the store is linkable again.
const cuelinks = require('../../services/cuelinks');
const Store = require('../../models/Store');
const Offer = require('../../models/Offer');
const { hostToDomain } = require('../../services/url');
const { uniqueSlug } = require('../../services/slug');
const { recomputeProduct } = require('../../services/pricing');
const { withLock } = require('../../utils/lock');

const LOCK_KEY = 'lock:syncCampaigns';
const LINKABLE = ['open', 'approved'];

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : undefined;
};

// "30 minutes" | "30 days" | "24 hours" -> hours
function cookieHours(v) {
  if (typeof v === 'number') return v;
  const m = /([\d.]+)\s*(minute|hour|day|month)/i.exec(String(v || ''));
  if (!m) return undefined;
  const mult = { minute: 1 / 60, hour: 1, day: 24, month: 720 }[m[2].toLowerCase()];
  return Math.round(parseFloat(m[1]) * mult * 100) / 100;
}

async function fetchAllCampaigns() {
  const all = [];
  let page = 1;
  for (;;) {
    const { data, meta } = await cuelinks.listCampaigns({ page });
    all.push(...(data || []));
    if (!meta || !meta.next_page) break;
    page = meta.next_page;
  }
  return all;
}

function cuelinksFields(c, now) {
  return {
    campaignId: c.id,
    accessStatus: c.access_status || 'unknown',
    payout: num(c.payout),
    payoutType: c.payout_type,
    cookieDuration: cookieHours(c.cookie_duration),
    epc7d: num(c.epc_7d),
    epc90d: num(c.epc_90d),
    deeplinkAllowed: !!c.deeplink_allowed,
    subIdsAllowed: !!c.sub_ids_allowed,
    syncedAt: now,
  };
}

async function upsertStore(c, now, summary) {
  const fields = cuelinksFields(c, now);
  const set = {};
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) set[`cuelinks.${k}`] = v;

  const byId = await Store.findOne({ 'cuelinks.campaignId': c.id });
  if (byId) {
    await Store.updateOne({ _id: byId._id }, { $set: set });
    summary.updated++;
    return;
  }
  const domain = c.domain ? hostToDomain(c.domain) : null;
  if (!domain) { summary.skipped++; return; }
  const byDomain = await Store.findOne({ domain });
  if (byDomain) {
    if (byDomain.cuelinks?.campaignId != null) {
      summary.conflicts.push({ domain, campaignId: c.id, existing: byDomain.cuelinks.campaignId });
      return;
    }
    await Store.updateOne({ _id: byDomain._id }, { $set: set }); // manual store gets its campaign
    summary.updated++;
    return;
  }
  const slug = await uniqueSlug(c.name || domain, (s) => Store.exists({ slug: s }));
  const logo = c.image && !/placeholder/i.test(c.image) ? c.image : undefined;
  await Store.create({ name: c.name || domain, slug, domain, logo, cuelinks: fields });
  summary.created++;
}

async function runSync() {
  const started = Date.now();
  const now = new Date();
  const campaigns = await fetchAllCampaigns(); // throws before any write if a page fails
  const summary = { campaigns: campaigns.length, created: 0, updated: 0, skipped: 0, missing: 0, conflicts: [], offersDeactivated: 0 };

  for (const c of campaigns) {
    if (c && c.id != null) await upsertStore(c, now, summary);
    else summary.skipped++;
  }

  const seen = campaigns.map((c) => c && c.id).filter((id) => id != null);
  const missing = await Store.updateMany(
    { 'cuelinks.campaignId': { $type: 'number', $nin: seen }, 'cuelinks.accessStatus': { $ne: 'missing' } },
    { $set: { 'cuelinks.accessStatus': 'missing', 'cuelinks.syncedAt': now } },
  );
  summary.missing = missing.modifiedCount;

  // Offers on non-linkable stores must not show publicly.
  const blocked = await Store.find({
    $or: [{ active: false }, { 'cuelinks.accessStatus': { $nin: LINKABLE } }],
  }).distinct('_id');
  const productIds = await Offer.find({ storeId: { $in: blocked }, status: 'active' }).distinct('productId');
  if (productIds.length) {
    const r = await Offer.updateMany({ storeId: { $in: blocked }, status: 'active' }, { $set: { status: 'inactive', inactiveReason: 'store' } });
    summary.offersDeactivated = r.modifiedCount;
    for (const pid of productIds) await recomputeProduct(pid);
  }

  // Stores that became linkable again: re-activate offers the sync itself deactivated.
  summary.offersReactivated = 0;
  const reactivate = await Offer.find({ status: 'inactive', inactiveReason: 'store', affiliated: true, storeId: { $nin: blocked } })
    .select('_id productId').lean();
  if (reactivate.length) {
    const r = await Offer.updateMany({ _id: { $in: reactivate.map((o) => o._id) } }, { $set: { status: 'active', inactiveReason: null } });
    summary.offersReactivated = r.modifiedCount;
    for (const pid of new Set(reactivate.map((o) => String(o.productId)))) await recomputeProduct(pid);
  }

  summary.ms = Date.now() - started;
  console.info('[syncCampaigns]', JSON.stringify({ ...summary, conflicts: summary.conflicts.length }));
  if (summary.conflicts.length) console.warn('[syncCampaigns] domain conflicts:', JSON.stringify(summary.conflicts.slice(0, 20)));
  return summary;
}

// Entry point for cron and the admin endpoint. { ran:false } when another run holds the lock.
const syncCampaigns = () => withLock(LOCK_KEY, 30 * 60, runSync);

module.exports = { syncCampaigns, runSync, cookieHours };

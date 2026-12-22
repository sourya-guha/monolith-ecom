// W4: daily Cuelinks transaction sync -> Conversion rows (matched to Clicks by subId).
const mongoose = require('mongoose');
const cuelinks = require('../../services/cuelinks');
const Conversion = require('../../models/Conversion');
const Click = require('../../models/Click');
const Store = require('../../models/Store');
const SyncState = require('../../models/SyncState');
const { withLock } = require('../../utils/lock');

const LOCK_KEY = 'lock:syncTransactions';
const CURSOR_KEY = 'transactions:updatedSince';
const DAY = 24 * 3600 * 1000;
const MAX_RANGE_DAYS = 89; // Cuelinks allows at most 90
const MAX_PAGES = 200;

const pick = (o, keys) => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
  return undefined;
};
const toNum = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
};
const toDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};
const ymd = (d) => d.toISOString().slice(0, 10);

// Field names are matched leniently; the raw payload is always kept on the Conversion.
function normalise(t) {
  const id = pick(t, ['id', 'transaction_id', 'txn_id']);
  if (id === undefined) return null;
  return {
    cuelinksTxnId: String(id),
    campaignId: toNum(pick(t, ['campaign_id', 'campaignId'])),
    subId: pick(t, ['sub_id', 'subid', 'sub_id1', 'subId']) !== undefined ? String(pick(t, ['sub_id', 'subid', 'sub_id1', 'subId'])) : undefined,
    status: pick(t, ['status', 'transaction_status']),
    saleAmount: toNum(pick(t, ['sale_amount', 'order_amount', 'amount', 'order_value'])),
    commission: toNum(pick(t, ['commission', 'publisher_commission', 'payout', 'user_commission'])),
    currency: pick(t, ['currency']) || 'INR',
    transactionDate: toDate(pick(t, ['transaction_date', 'created_at', 'date', 'order_date'])),
  };
}

async function fetchAll(updatedSince) {
  const all = [];
  let page = 1;
  for (let i = 0; i < MAX_PAGES; i++) {
    const json = await cuelinks.listTransactions({ updatedSince, page });
    const rows = json.data?.transactions || json.data || json.transactions || [];
    all.push(...rows);
    const next = json.meta?.next_page;
    if (!next) break;
    page = next;
  }
  return all;
}

async function runSync() {
  const started = new Date();
  const floor = new Date(started.getTime() - MAX_RANGE_DAYS * DAY);
  const state = await SyncState.findOne({ key: CURSOR_KEY });
  let since = toDate(state?.value) || floor;
  if (since < floor) since = floor;

  const rows = await fetchAll(ymd(since)); // throws before any write if a page fails
  const summary = { fetched: rows.length, created: 0, updated: 0, linkedToClick: 0, skipped: 0, since: ymd(since) };
  const storeByCampaign = new Map();

  for (const t of rows) {
    const n = t && normalise(t);
    if (!n) { summary.skipped++; continue; }
    if (n.campaignId !== undefined && !storeByCampaign.has(n.campaignId)) {
      storeByCampaign.set(n.campaignId, (await Store.findOne({ 'cuelinks.campaignId': n.campaignId }).select('_id').lean())?._id || null);
    }
    const doc = { ...n, raw: t };
    if (n.campaignId !== undefined && storeByCampaign.get(n.campaignId)) doc.storeId = storeByCampaign.get(n.campaignId);
    if (n.subId && /^[a-f0-9]{24}$/i.test(n.subId) && mongoose.isValidObjectId(n.subId)) {
      const click = await Click.findById(n.subId).select('_id storeId').lean();
      if (click) {
        doc.clickId = click._id;
        if (!doc.storeId) doc.storeId = click.storeId;
        summary.linkedToClick++;
      }
    }
    const r = await Conversion.updateOne({ cuelinksTxnId: n.cuelinksTxnId }, { $set: doc }, { upsert: true });
    if (r.upsertedCount) summary.created++; else summary.updated++;
  }

  // One day of overlap: re-fetched rows are idempotent upserts and catch late status updates.
  await SyncState.updateOne({ key: CURSOR_KEY }, { $set: { value: new Date(started.getTime() - DAY).toISOString() } }, { upsert: true });
  console.info('[syncTransactions]', JSON.stringify(summary));
  return summary;
}

const syncTransactions = () => withLock(LOCK_KEY, 30 * 60, runSync);

module.exports = { syncTransactions, runSync, normalise, CURSOR_KEY };

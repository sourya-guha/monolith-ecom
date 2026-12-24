// W6: nightly stale flagging + price/score recompute.
const Offer = require('../../models/Offer');
const Product = require('../../models/Product');
const { recomputeProduct } = require('../../services/pricing');
const { recomputeCategoryScores } = require('../../services/scoring');
const { recomputeVisibility, recomputeIndexable } = require('../../services/categoryTree');
const { invalidateCatalog } = require('../../utils/cache');
const { withLock } = require('../../utils/lock');

const LOCK_KEY = 'lock:nightlyRecompute';
const STALE_DAYS = 14;

async function runRecompute(now = new Date()) {
  const started = Date.now();
  const cutoff = new Date(now.getTime() - STALE_DAYS * 24 * 3600 * 1000);

  // 1. Offers not re-checked for 14 days go stale (excluded from lowestPrice and public pages).
  const stale = await Offer.updateMany(
    { status: 'active', $or: [{ lastCheckedAt: { $lt: cutoff } }, { lastCheckedAt: null, createdAt: { $lt: cutoff } }] },
    { $set: { status: 'stale' } },
  );

  // 2. Price fields for every published product, then scores per category.
  const products = await Product.find({ status: 'published' }).select('_id categoryId').lean();
  for (const p of products) await recomputeProduct(p._id);
  const categoryIds = [...new Set(products.map((p) => String(p.categoryId)))];
  let scored = 0;
  for (const id of categoryIds) scored += await recomputeCategoryScores(id);

  // 3. Category visibility (FR-42) and the thin-page rule (FR-46).
  const visibility = await recomputeVisibility();
  const indexable = await recomputeIndexable();

  await invalidateCatalog();
  const summary = { staleOffers: stale.modifiedCount, products: products.length, categories: categoryIds.length, scored, visibility, indexable, ms: Date.now() - started };
  console.info('[nightlyRecompute]', JSON.stringify(summary));
  return summary;
}

const nightlyRecompute = () => withLock(LOCK_KEY, 60 * 60, runRecompute);

module.exports = { nightlyRecompute, runRecompute, STALE_DAYS };

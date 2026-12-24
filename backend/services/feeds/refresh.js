// W7: daily price refresh (FR-30 to FR-34). For every feed store, reads the public Shopify feed and
// updates price / mrp / stock of the offers that already exist. It never creates products, never
// changes text, never re-picks a variant and never calls Cuelinks.
const Offer = require('../../models/Offer');
const Store = require('../../models/Store');
const shopify = require('./shopify');
const { FEED_STORES } = require('./stores');
const { recomputeProduct, recordPriceChange } = require('../pricing');
const { invalidateCatalog } = require('../../utils/cache');
const { recomputeVisibility, recomputeIndexable } = require('../categoryTree');
const { syncLabelFacts, categorySlugLookup } = require('./facts');

const ANOMALY_RATIO = 0.70; // FR-32
const GONE_AFTER = 3; // FR-33: missing from 3 successful fetches in a row
const RETRY_DELAY_MS = 30000; // FR-34: one retry after 30 s
const PAGE_SIZE = 250; // shopify.js page size

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// '/products/<handle>' and '?variant=<id>' from a stored storeUrl.
function parseStoreUrl(storeUrl) {
  try {
    const u = new URL(storeUrl);
    const m = u.pathname.match(/\/products\/([^/?#]+)/);
    if (!m) return null;
    return { handle: decodeURIComponent(m[1]).toLowerCase(), variantId: u.searchParams.get('variant') || null };
  } catch { return null; }
}

// handle -> { variants: Map(id -> variant), first }
function indexFeed(items) {
  const index = new Map();
  for (const p of items) {
    if (!p || !p.handle || !Array.isArray(p.variants) || !p.variants.length) continue;
    index.set(String(p.handle).toLowerCase(), {
      variants: new Map(p.variants.map((v) => [String(v.id), v])),
      first: p.variants[0],
    });
  }
  return index;
}

// The stored variant only: never another pack size (design W7, "no re-picking").
function matchVariant(index, ref) {
  const entry = ref && index.get(ref.handle);
  if (!entry) return null;
  return ref.variantId ? entry.variants.get(String(ref.variantId)) || null : entry.first;
}

function feedValues(v) {
  const price = Number(v.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  const compare = Number(v.compare_at_price);
  return { price, mrp: Number.isFinite(compare) && compare > price ? compare : price, inStock: !!v.available };
}

// Fetch with one retry. A partial fetch (a later page fails) throws inside fetchAllProducts, so it
// counts as failed; a feed cut off at the page cap counts as partial too (we can't tell what's missing).
async function fetchStore(domain, fetcher, retryDelayMs) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await sleep(retryDelayMs);
    try {
      const items = await fetcher(domain);
      if (!Array.isArray(items)) throw new Error('not a product list');
      const cap = (shopify._opts && shopify._opts.maxPages) * PAGE_SIZE;
      if (cap && items.length >= cap) throw new Error(`feed hit the ${shopify._opts.maxPages}-page cap: partial`);
      return items;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/**
 * @param {object} [opts]
 * @param {string[]} [opts.stores]       domains (default FEED_STORES)
 * @param {Function} [opts.fetcher]      domain -> raw Shopify products (default shopify.fetchAllProducts)
 * @param {number}   [opts.retryDelayMs] wait before the single retry
 * @param {Date}     [opts.now]
 * @param {Function} [opts.log]
 * @returns {{status: 'ok'|'partial'|'failed', summary: object, errors: {scope, message}[], touched: string[]}}
 */
async function refreshPrices({
  stores = FEED_STORES, fetcher = shopify.fetchAllProducts, retryDelayMs = RETRY_DELAY_MS,
  now = new Date(), log = () => {},
} = {}) {
  const started = Date.now();
  const summary = {
    stores: 0, storesFailed: 0, offersChecked: 0, priceChanges: 0, stockChanges: 0,
    anomalies: 0, missing: 0, gone: 0, reactivated: 0, ms: 0,
  };
  const errors = [];
  const touched = new Set();
  const slugFor = categorySlugLookup();
  summary.factsUpdated = 0;

  for (const domain of stores) {
    summary.stores++;
    const store = await Store.findOne({ domain });
    if (!store) {
      summary.storesFailed++;
      errors.push({ scope: domain, message: 'no store with this domain' });
      continue;
    }
    let items;
    try {
      items = await fetchStore(domain, fetcher, retryDelayMs);
    } catch (e) {
      // FR-34: offers of a failed store are left untouched (not checked, not missing).
      summary.storesFailed++;
      errors.push({ scope: domain, message: e.message });
      log(`${domain}: FAILED ${e.message}`);
      continue;
    }
    const index = indexFeed(items);
    const offers = await Offer.find({ storeId: store._id, storeUrl: /\/products\// });

    for (const offer of offers) {
      const v = matchVariant(index, parseStoreUrl(offer.storeUrl));
      const values = v && feedValues(v);
      if (!values) {
        // missing from a successful fetch (or an unusable price row)
        offer.missingCount = (offer.missingCount || 0) + 1;
        summary.missing++;
        if (offer.missingCount >= GONE_AFTER && offer.status !== 'inactive') {
          offer.status = 'inactive';
          offer.inactiveReason = 'gone';
          summary.gone++;
          touched.add(String(offer.productId));
        }
        await offer.save();
        continue;
      }

      summary.offersChecked++;
      offer.missingCount = 0;
      offer.lastCheckedAt = now;
      let statusChanged = false;
      if (offer.status === 'stale' || (offer.status === 'inactive' && offer.inactiveReason === 'gone')) {
        if (offer.affiliated && store.linkable) {
          offer.status = 'active'; offer.inactiveReason = null;
        } else {
          offer.status = 'inactive'; offer.inactiveReason = offer.affiliated ? 'store' : 'unaffiliated';
        }
        summary.reactivated += offer.status === 'active' ? 1 : 0;
        statusChanged = true;
      }

      if (offer.price > 0 && Math.abs(values.price - offer.price) / offer.price > ANOMALY_RATIO) {
        // FR-32: keep the old price; the new one waits for an admin.
        offer.pendingPrice = { ...values, seenAt: now };
        summary.anomalies++;
        await offer.save();
        if (statusChanged) touched.add(String(offer.productId));
        continue;
      }

      const prev = { oldPrice: offer.price, oldInStock: offer.inStock };
      const priceChanged = values.price !== offer.price;
      const stockChanged = values.inStock !== !!offer.inStock;
      offer.price = values.price;
      offer.mrp = values.mrp;
      offer.inStock = values.inStock;
      offer.pendingPrice = null; // a sane price again: any queued anomaly is obsolete
      await offer.save();
      if (priceChanged) summary.priceChanges++;
      if (stockChanged) summary.stockChanges++;
      if (priceChanged || stockChanged) await recordPriceChange(offer, prev);
      if (priceChanged || stockChanged || statusChanged) touched.add(String(offer.productId));
    }
    // W9 step 5 / T10.1: re-extract label facts when the store text changed. The text stays in memory.
    const bodies = new Map(items.filter((p) => p && p.handle).map((p) => [String(p.handle).toLowerCase(), p.body_html]));
    const seen = new Set();
    for (const offer of offers) {
      const ref = parseStoreUrl(offer.storeUrl);
      const key = String(offer.productId);
      if (!ref || seen.has(key)) continue;
      seen.add(key);
      try {
        const plan = await syncLabelFacts(offer.productId, bodies.get(ref.handle), { url: offer.storeUrl, slugFor });
        if (plan) { summary.factsUpdated++; if (plan.set.length) touched.add(key); }
      } catch (e) {
        errors.push({ scope: `${domain} facts`, message: e.message });
      }
    }
    log(`${domain}: ${offers.length} offers`);
  }

  const slugs = [];
  for (const id of touched) {
    const p = await recomputeProduct(id);
    if (p && p.slug) slugs.push(p.slug);
  }
  if (touched.size) await invalidateCatalog({ slugs }); // clears caches and revalidates the product pages

  // FR-42 / FR-46: product counts and stock may have changed, so visibility and thin-page flags too.
  try {
    await recomputeVisibility();
    await recomputeIndexable();
    await invalidateCatalog();
  } catch (e) {
    errors.push({ scope: 'visibility', message: e.message });
  }

  summary.ms = Date.now() - started;
  const status = summary.storesFailed === 0 ? 'ok' : (summary.storesFailed < summary.stores ? 'partial' : 'failed');
  return { status, summary, errors, touched: [...touched] };
}

module.exports = { refreshPrices, parseStoreUrl, indexFeed, matchVariant, ANOMALY_RATIO, GONE_AFTER };

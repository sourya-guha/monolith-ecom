// Imports one Shopify store's feed: products that fit an existing Sanavia category are created as
// PUBLISHED products with a Cuelinks offer; products already imported (same store + product handle)
// get their price and stock refreshed instead. Everything else in the feed is ignored and not stored.
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const Offer = require('../../models/Offer');
const Store = require('../../models/Store');
const { fetchAllProducts, normalise } = require('./shopify');
const { selectProducts } = require('./classify');
const { upsertOffer } = require('../offerUpsert');
const { syncLabelFacts, categorySlugLookup } = require('./facts');
const { uniqueSlug } = require('../slug');

// Feeds use internal vendor labels; show the real brand.
const BRAND = {
  'purenutrition.in': 'Pure Nutrition', 'steadfastnutrition.in': 'Steadfast Nutrition', 'swisse.co.in': 'Swisse',
  'neuherbs.com': 'Neuherbs', 'bigmusclesnutrition.com': 'Big Muscles Nutrition', 'wellbeingnutrition.com': 'Wellbeing Nutrition',
  'mysleepwell.com': 'Sleepwell', 'sleepycat.in': 'Sleepycat', 'kurlon.com': 'Kurlon',
  'gonoise.com': 'Noise', 'boldfit.com': 'Boldfit', 'boat-lifestyle.com': 'boAt', 'goboult.co.in': 'Boult',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const displayTitle = (item) => (item.variantTitle ? `${item.title}, ${item.variantTitle}` : item.title);

// The offer already created for this store product, if any (matched on the product handle,
// because the chosen variant can change between runs).
function findExistingOffer(storeId, handle) {
  return Offer.findOne({ storeId, storeUrl: new RegExp(`/products/${escapeRe(handle)}(\\?|$)`) });
}

/**
 * @param {string} domain e.g. 'kurlon.com' (a Store with this domain must exist)
 * @param {{commit?: boolean, throttleMs?: number, log?: Function, items?: object[]}} opts
 *   commit=false is a dry run: reads the feed and the database, writes nothing.
 *   items: pre-fetched raw Shopify products (tests); otherwise the live feed is read.
 */
async function importStore(domain, { commit = false, throttleMs = 200, log = () => {}, items } = {}) {
  const store = await Store.findOne({ domain });
  if (!store) throw new Error(`No store with domain ${domain}. Run the campaign sync first.`);
  const raw = items || await fetchAllProducts(domain);
  const { selected, skipped } = selectProducts(raw.map((p) => normalise(domain, p)).filter(Boolean));
  const categories = new Map((await Category.find({}).select('slug').lean()).map((c) => [c.slug, c._id]));
  const brand = BRAND[domain];
  // Store text by handle, in memory only (FR-50): used for label facts, never saved.
  const bodies = new Map(raw.filter((p) => p && p.handle).map((p) => [p.handle, p.body_html]));
  const slugFor = categorySlugLookup();

  const report = { domain, feedProducts: raw.length, selected: selected.length, created: 0, updated: 0, inactive: 0, failed: 0, skipped, errors: [] };
  let last = 0;
  for (const { item, category } of selected) {
    const categoryId = categories.get(category);
    if (!categoryId) { report.failed++; report.errors.push(`${item.title}: category ${category} missing`); continue; }
    const existing = await findExistingOffer(store._id, item.handle);
    if (!commit) { existing ? report.updated++ : report.created++; continue; }

    const wait = last + throttleMs - Date.now(); // each offer = one Cuelinks convert call
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      let productId = existing && existing.productId;
      if (!productId) {
        const title = displayTitle(item);
        const b = brand || item.vendor || undefined;
        const slugBase = b && !title.toLowerCase().includes(b.toLowerCase()) ? `${b} ${title}` : title;
        const product = await Product.create({
          title, brand: b, categoryId, images: item.images,
          slug: await uniqueSlug(slugBase, (s) => Product.exists({ slug: s })),
          tags: ['feed', `feed:${domain}`],
          status: 'published', publishedAt: new Date(),
        });
        productId = product._id;
      }
      const res = await upsertOffer({
        productId, url: item.storeUrl, storeId: store._id,
        price: item.price, mrp: item.mrp, inStock: item.inStock, source: 'feed',
      });
      if (res.code >= 400) throw new Error(res.body.message);
      await syncLabelFacts(productId, bodies.get(item.handle), { url: item.storeUrl, slugFor });
      existing ? report.updated++ : report.created++;
      if (res.body.offer.status !== 'active') report.inactive++;
      log(`  ${existing ? 'updated' : 'created'} [${category}] ${displayTitle(item)} ₹${item.price}`);
    } catch (e) {
      report.failed++;
      report.errors.push(`${item.title}: ${e.message}`);
    }
  }
  return report;
}

module.exports = { importStore, BRAND };

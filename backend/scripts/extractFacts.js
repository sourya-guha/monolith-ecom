// Reads label facts for one product type from the stores' live feeds (FR-50, FR-51, design W9).
//
//   node scripts/extractFacts.js --type protein            # dry run: hit rate per key, writes nothing
//   node scripts/extractFacts.js --type protein --commit   # saves high-confidence facts, queues the rest
//
// The store text is fetched and read in memory only; just the facts and a hash of the text are saved.
// With --commit, a product whose text hash is unchanged is skipped. Needs MONGO_URI.
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const Store = require('../models/Store');
const { fetchAllProducts } = require('../services/feeds/shopify');
const { extractFacts, hashText, parserFor, applyFacts, hitRate } = require('../services/feeds/facts');

const handleOf = (url) => (String(url).match(/\/products\/([^/?#]+)/) || [])[1] || null;

// fetchStore(domain) → raw Shopify products (with body_html). Injected in tests.
async function runExtract({ typeSlug, commit = false, fetchStore = fetchAllProducts, log = () => {} }) {
  const parser = parserFor(typeSlug);
  if (!parser) throw new Error(`no fact parser for type "${typeSlug}"`);
  const category = await Category.findOne({ slug: typeSlug }).lean();
  if (!category) throw new Error(`no category "${typeSlug}"`);

  const products = await Product.find({ categoryId: category._id, status: 'published' });
  const offers = await Offer.find({ productId: { $in: products.map((p) => p._id) }, source: 'feed' }).lean();
  const stores = await Store.find({ _id: { $in: [...new Set(offers.map((o) => String(o.storeId)))] } }).lean();
  const domainOf = new Map(stores.map((s) => [String(s._id), s.domain]));

  const byStore = new Map(); // domain → Map(handle → body_html), dropped when the run ends
  const summary = { products: products.length, withText: 0, unchanged: 0, set: 0, review: 0, storesFailed: [] };
  const results = [];
  for (const p of products) {
    const offer = offers.find((o) => String(o.productId) === String(p._id));
    const domain = offer && domainOf.get(String(offer.storeId));
    const handle = offer && handleOf(offer.storeUrl);
    if (!domain || !handle) continue;
    if (!byStore.has(domain)) {
      try {
        const items = await fetchStore(domain);
        byStore.set(domain, new Map(items.map((i) => [i.handle, i.body_html || ''])));
      } catch (err) {
        summary.storesFailed.push(`${domain}: ${err.message}`);
        byStore.set(domain, new Map());
      }
    }
    const html = byStore.get(domain).get(handle);
    if (!html) continue;
    summary.withText++;
    const sourceHash = hashText(html);
    if (commit && p.sourceHash === sourceHash) { summary.unchanged++; continue; }
    const facts = extractFacts(typeSlug, html);
    results.push(facts);
    log(`${p.slug}: ${facts.map((f) => `${f.key}=${f.value}${f.confidence === 'low' ? '?' : ''}`).join(', ') || '(none)'}`);
    if (commit) {
      const plan = await applyFacts(p, facts, { url: offer.storeUrl, sourceHash });
      summary.set += plan.set.length;
      summary.review += plan.review.length;
    }
  }
  summary.hitRate = hitRate(results, parser.KEYS);
  return summary;
}

async function main() {
  const args = process.argv.slice(2);
  const typeSlug = args.includes('--type') ? args[args.indexOf('--type') + 1] : null;
  if (!typeSlug) throw new Error('usage: node scripts/extractFacts.js --type <category-slug> [--commit] [--verbose]');
  const commit = args.includes('--commit');
  // .env is loaded only when run from the command line, so tests that require this file never read it.
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
  await mongoose.connect(process.env.MONGO_URI);
  const s = await runExtract({ typeSlug, commit, log: args.includes('--verbose') ? console.log : () => {} });
  console.log(`${commit ? 'COMMIT' : 'DRY RUN'} ${typeSlug}: ${s.products} products, ${s.withText} with store text`
    + (commit ? `, ${s.unchanged} unchanged, ${s.set} facts saved, ${s.review} sent to review` : ''));
  for (const [k, r] of Object.entries(s.hitRate)) {
    console.log(`  ${k.padEnd(20)} ${(r.rate * 100).toFixed(0).padStart(3)}%  (high ${r.high}, low ${r.low}, of ${r.total})`);
  }
  if (s.storesFailed.length) console.log('  stores failed:', s.storesFailed.join('; '));
}

if (require.main === module) {
  main()
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}

module.exports = { runExtract };

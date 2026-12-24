// Prototype data seeder: pulls real products from open-campaign Shopify stores and imports them.
//
//   node scripts/demo/seedFromShopify.js            # dry run: prints the rows it would import
//   node scripts/demo/seedFromShopify.js --commit   # imports via services/importer, publishes, tags 'demo-seed'
//
// Prices, MRP and stock come live from each store's public /products.json feed.
// Specs, scores and pros/cons are NOT filled: a human (or the future data pipeline) must add them.
// Remove all demo products later with: Product.deleteMany({ tags: 'demo-seed' }) (and their offers).
// NOTE: connects to MONGO_URI from .env and calls the Cuelinks API on --commit.
require('dotenv').config({ quiet: true });

const BLOCK = /testo|fat ?burn|burner|libido|sexual|shilajit|stamina|weight ?loss|slim|keto|detox|\bcure|combo|pack of [2-9]|sample|trial|bar\b|cookie|shaker|strap|charger|cable|cover|protector|gift card|sachet|\bfree\b|freak|benchmark|prebook|\bpass\b|\bref\b|refurb|juice|kid|child|baby|infant/i;
const SUPPLEMENT_BLOCK = /diabet|ayurved|liver|kidney|thyroid|pcos|immunity booster/i;
const SUPPLEMENT_CATS = new Set(['protein', 'multivitamin', 'omega-3']);

// domain -> [category slug, title regex, max products]
const SOURCES = {
  'steadfastnutrition.in': [['protein', /whey/i, 3]],
  'bigmusclesnutrition.com': [['protein', /whey/i, 3]],
  'neuherbs.com': [['protein', /whey/i, 2], ['omega-3', /omega|fish oil/i, 2]],
  'wellbeingnutrition.com': [['protein', /protein/i, 2], ['multivitamin', /multivitamin|multi-vitamin/i, 2], ['omega-3', /omega/i, 2]],
  'purenutrition.in': [['multivitamin', /multivitamin/i, 2], ['omega-3', /omega|fish oil/i, 2]],
  'swisse.co.in': [['multivitamin', /multivitamin/i, 2], ['omega-3', /fish oil|omega/i, 2]],
  'gonoise.com': [['smartwatch', /watch/i, 3]],
  'goboult.co.in': [['smartwatch', /watch/i, 2]],
  'boat-lifestyle.com': [['smartwatch', /watch/i, 2]],
  'boldfit.com': [['yoga-mat', /yoga mat/i, 2], ['dumbbells', /dumbbell/i, 2]],
  'sleepycat.in': [['mattress', /mattress/i, 2], ['pillow', /pillow/i, 1]],
  'kurlon.com': [['mattress', /mattress/i, 2]],
  'mysleepwell.com': [['pillow', /pillow/i, 2], ['mattress', /mattress/i, 1]],
};

// Store feeds use internal vendor labels; map them to the real brand name.
const BRAND = {
  'boat-lifestyle.com': 'boAt', 'kurlon.com': 'Kurlon', 'mysleepwell.com': 'Sleepwell', 'sleepycat.in': 'Sleepycat',
  'swisse.co.in': 'Swisse', 'bigmusclesnutrition.com': 'Big Muscles Nutrition', 'goboult.co.in': 'Boult',
  'boldfit.com': 'Boldfit', 'gonoise.com': 'Noise', 'steadfastnutrition.in': 'Steadfast Nutrition',
  'wellbeingnutrition.com': 'Wellbeing Nutrition', 'neuherbs.com': 'Neuherbs',
};

const slugify = (s) => String(s).toLowerCase().replace(/₹/g, 'rs').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function fetchProducts(domain) {
  const res = await fetch(`https://www.${domain}/products.json?limit=250`, {
    headers: { 'user-agent': 'Mozilla/5.0 (Sanavia prototype seeder)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.products) ? data.products : [];
}

function toRow(domain, category, p) {
  const title = clean(p.title);
  const variant = (p.variants || []).find((v) => v.available) || null;
  if (!variant) return null; // only in-stock products for the prototype
  const price = Number(variant.price);
  if (!(price > 0)) return null;
  const compare = Number(variant.compare_at_price);
  const image = (p.images && p.images[0] && p.images[0].src) || '';
  if (!image) return null;
  const brand = BRAND[domain] || clean(p.vendor) || domain.split('.')[0];
  const variantTitle = clean(variant.title);
  const fullTitle = variantTitle && variantTitle !== 'Default Title' ? `${title}, ${variantTitle}` : title;
  if (BLOCK.test(fullTitle) || (SUPPLEMENT_CATS.has(category) && SUPPLEMENT_BLOCK.test(fullTitle))) return null;
  const slugBase = fullTitle.toLowerCase().includes(brand.toLowerCase()) ? fullTitle : `${brand} ${fullTitle}`;
  return {
    product_slug: slugify(slugBase),
    title: fullTitle,
    brand,
    category_slug: category,
    image_url: image.startsWith('//') ? `https:${image}` : image,
    store_url: `https://www.${domain}/products/${p.handle}?variant=${variant.id}`,
    price,
    mrp: compare > price ? compare : price,
    in_stock: 'true',
  };
}

async function collectRows() {
  const rows = [];
  const seen = new Set();
  for (const [domain, rules] of Object.entries(SOURCES)) {
    let products;
    try { products = await fetchProducts(domain); } catch (e) { console.warn(`skip ${domain}: ${e.message}`); continue; }
    for (const [category, re, max] of rules) {
      let taken = 0;
      for (const p of products) {
        if (taken >= max) break;
        if (!re.test(p.title || '')) continue;
        const row = toRow(domain, category, p);
        if (!row || seen.has(row.product_slug)) continue;
        seen.add(row.product_slug);
        rows.push(row);
        taken++;
      }
    }
  }
  return rows;
}

function toCsv(rows) {
  const headers = ['product_slug', 'title', 'brand', 'category_slug', 'image_url', 'store_url', 'price', 'mrp', 'in_stock'];
  return [headers.join(','), ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(','))].join('\n') + '\n';
}

(async () => {
  const doCommit = process.argv.includes('--commit');
  const rows = await collectRows();
  console.log(`Collected ${rows.length} products`);
  for (const r of rows) console.log(`  [${r.category_slug}] ${r.title} | ${r.brand} | ₹${r.price} (MRP ₹${r.mrp})`);
  if (!doCommit) { console.log('\nDry run. Re-run with --commit to import.'); return; }

  const mongoose = require('mongoose');
  const { commit } = require('../../services/importer');
  const Product = require('../../models/Product');
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const result = await commit(toCsv(rows));
    console.log('\nImport summary:', JSON.stringify(result.summary));
    for (const r of result.results.filter((x) => x.status === 'failed' || x.status === 'skipped')) {
      console.log(`  row ${r.row}: ${r.status} ${r.message || JSON.stringify(r.errors)}`);
    }
    const slugs = result.results.filter((x) => x.slug).map((x) => x.slug);
    const upd = await Product.updateMany(
      { slug: { $in: slugs }, status: 'draft' },
      { $set: { status: 'published', publishedAt: new Date() }, $addToSet: { tags: 'demo-seed' } },
    );
    console.log(`Published and tagged demo-seed: ${upd.modifiedCount}`);
    const inactive = result.results.filter((x) => x.offerStatus && x.offerStatus !== 'active').length;
    if (inactive) console.log(`Offers saved inactive (store not linkable/affiliated): ${inactive}`);
  } finally {
    await mongoose.disconnect();
  }
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });

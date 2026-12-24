// Reads a Shopify store's public product feed (/products.json), page by page.
// Polite by design: one request at a time with a pause between pages, a clear user agent,
// and a hard page cap. Used by the feed import (scripts/importFeeds.js) and, later, the nightly refresh.

const PAGE_SIZE = 250; // Shopify's maximum
const opts = { delayMs: 1000, timeoutMs: 20000, maxPages: 20 }; // tests may shrink delayMs
const UA = 'Mozilla/5.0 (compatible; SanaviaBot/1.0; +https://sanavia.in/about)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(domain, page) {
  const res = await fetch(`https://www.${domain}/products.json?limit=${PAGE_SIZE}&page=${page}`, {
    headers: { 'user-agent': UA, accept: 'application/json' },
    signal: AbortSignal.timeout(opts.timeoutMs),
  });
  if (!res.ok) throw new Error(`${domain} page ${page}: HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.products)) throw new Error(`${domain} page ${page}: not a Shopify product feed`);
  return data.products;
}

// Returns every product in the store's feed (raw Shopify objects).
async function fetchAllProducts(domain) {
  const all = [];
  for (let page = 1; page <= opts.maxPages; page++) {
    if (page > 1) await sleep(opts.delayMs);
    const products = await fetchPage(domain, page);
    all.push(...products);
    if (products.length < PAGE_SIZE) break;
  }
  return all;
}

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const absolute = (src) => (String(src || '').startsWith('//') ? `https:${src}` : String(src || ''));

// Trial sizes are not what a comparison should be based on.
const TRIAL_VARIANT = /\b[1-6] ?sachets?\b|\btrial\b|\bsample\b|\btravel\b/i;

// Picks the variant to list: the cheapest in-stock regular pack (e.g. 1 kg over 2 kg, 30 sachets
// over a 2-sachet trial), else any in-stock variant, else the first. Returns a flat record.
function pickVariant(variants) {
  const inStock = variants.filter((v) => v.available && Number(v.price) > 0);
  const regular = inStock.filter((v) => !TRIAL_VARIANT.test(v.title || ''));
  const pool = regular.length ? regular : inStock;
  if (pool.length) return pool.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a));
  return variants[0];
}

function normalise(domain, p) {
  const variants = Array.isArray(p.variants) ? p.variants : [];
  const variant = pickVariant(variants);
  if (!variant) return null;
  const price = Number(variant.price);
  const compare = Number(variant.compare_at_price);
  const variantTitle = clean(variant.title);
  const title = clean(p.title);
  return {
    domain,
    shopifyId: p.id,
    handle: p.handle,
    title,
    variantTitle: variantTitle && variantTitle !== 'Default Title' ? variantTitle : '',
    vendor: clean(p.vendor),
    productType: clean(p.product_type),
    tags: Array.isArray(p.tags) ? p.tags.map(clean) : String(p.tags || '').split(',').map(clean).filter(Boolean),
    images: (p.images || []).map((i) => absolute(i.src)).filter(Boolean).slice(0, 6),
    price: Number.isFinite(price) ? price : null,
    mrp: Number.isFinite(compare) && compare > price ? compare : (Number.isFinite(price) ? price : null),
    inStock: !!variant.available,
    storeUrl: `https://www.${domain}/products/${p.handle}${variants.length > 1 ? `?variant=${variant.id}` : ''}`,
  };
}

module.exports = { fetchAllProducts, normalise, _opts: opts };

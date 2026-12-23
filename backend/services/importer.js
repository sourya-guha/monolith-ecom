// W5: CSV import. preview() validates and writes nothing; commit() upserts products + offers.
const Product = require('../models/Product');
const Category = require('../models/Category');
const Store = require('../models/Store');
const { parseCsvObjects } = require('./csv');
const { normaliseStoreUrl, domainCandidates } = require('./url');
const { slugify } = require('./slug');
const { upsertOffer } = require('./offerUpsert');

const MAX_ROWS = 500;
const MAX_BYTES = 1024 * 1024;
const REQUIRED = ['title', 'category_slug', 'store_url', 'price'];
const TEMPLATE_HEADERS = ['product_slug', 'title', 'brand', 'category_slug', 'image_url', 'store_url', 'price', 'mrp', 'in_stock', 'spec.proteinPerServingG', 'spec.servingSizeG', 'spec.servingsPerPack'];

class ImportError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const num = (v) => (v === '' || v == null ? null : Number(v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseBool(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === '') return true;
  if (['true', 'yes', 'y', '1', 'in stock'].includes(s)) return true;
  if (['false', 'no', 'n', '0', 'out of stock'].includes(s)) return false;
  return undefined;
}

function specValue(v) {
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
  return v;
}

function parseInput(csv) {
  if (typeof csv !== 'string' || !csv.trim()) throw new ImportError('csv is required');
  if (Buffer.byteLength(csv) > MAX_BYTES) throw new ImportError('CSV is larger than 1MB', 413);
  let parsed;
  try { parsed = parseCsvObjects(csv); } catch (e) { throw new ImportError(e.message); }
  const missing = REQUIRED.filter((h) => !parsed.headers.includes(h));
  if (missing.length) throw new ImportError(`Missing required column(s): ${missing.join(', ')}`);
  if (!parsed.records.length) throw new ImportError('CSV has no data rows');
  if (parsed.records.length > MAX_ROWS) throw new ImportError(`Too many rows (max ${MAX_ROWS})`, 413);
  return parsed;
}

async function validate(csv) {
  const { records } = parseInput(csv);
  const categories = new Map((await Category.find({}).select('slug').lean()).map((c) => [c.slug, c._id]));
  const storeCache = new Map();
  const findStore = async (url) => {
    for (const d of domainCandidates(url)) {
      if (!storeCache.has(d)) storeCache.set(d, await Store.findOne({ domain: d }));
      if (storeCache.get(d)) return storeCache.get(d);
    }
    return null;
  };

  const rows = [];
  for (const { line, values: v } of records) {
    const errors = [];
    const err = (field, message) => errors.push({ field, message });
    if (v.title.length < 2) err('title', 'title is required (min 2 chars)');
    if (!categories.has(v.category_slug)) err('category_slug', `Unknown category "${v.category_slug}"`);
    const price = num(v.price);
    if (price === null || !Number.isFinite(price) || price < 0) err('price', 'price must be a number >= 0');
    const mrp = num(v.mrp);
    if (mrp !== null && (!Number.isFinite(mrp) || mrp < 0)) err('mrp', 'mrp must be a number >= 0');
    const inStock = parseBool(v.in_stock);
    if (inStock === undefined) err('in_stock', 'in_stock must be true/false/yes/no/1/0');
    if (v.image_url && !/^https?:\/\//i.test(v.image_url)) err('image_url', 'image_url must be an http(s) URL');

    let storeUrl = null;
    let store = null;
    try {
      storeUrl = normaliseStoreUrl(v.store_url);
      if (!/^https?:$/.test(new URL(storeUrl).protocol)) throw new Error('protocol');
      store = await findStore(storeUrl);
      if (!store) err('store_url', 'No store matches this domain (sync campaigns or add the store first)');
    } catch { err('store_url', 'store_url is not a valid http(s) URL'); }

    const slug = slugify(v.product_slug) || slugify(`${v.brand || ''} ${v.title}`);
    if (!slug) err('title', 'could not derive a product slug');
    const specs = {};
    for (const [h, val] of Object.entries(v)) if (h.startsWith('spec.') && val !== '') specs[h.slice(5)] = specValue(val);

    rows.push({
      row: line, errors, slug,
      data: errors.length ? null : {
        title: v.title, brand: v.brand || undefined, categoryId: categories.get(v.category_slug), image: v.image_url || undefined,
        storeUrl, price, mrp, inStock, specs, slug, storeId: store._id,
      },
      summary: { title: v.title, slug, category: v.category_slug, store: store ? store.name : null, linkable: store ? store.linkable : null, price },
    });
  }
  return rows;
}

async function preview(csv) {
  const rows = await validate(csv);
  const slugs = rows.filter((r) => !r.errors.length).map((r) => r.slug);
  const existing = new Set((await Product.find({ slug: { $in: slugs } }).select('slug').lean()).map((p) => p.slug));
  const out = rows.map((r) => ({ row: r.row, ok: !r.errors.length, errors: r.errors, ...r.summary, productExists: existing.has(r.slug) }));
  return {
    total: rows.length,
    valid: out.filter((r) => r.ok).length,
    invalid: out.filter((r) => !r.ok).length,
    rows: out,
  };
}

async function upsertProduct(d) {
  let product = await Product.findOne({ slug: d.slug });
  if (product) {
    if (Object.keys(d.specs).length) { for (const [k, val] of Object.entries(d.specs)) product.specs.set(k, val); }
    if (d.image && !(product.images || []).length) product.images = [d.image];
    await product.save();
    return { product, created: false };
  }
  product = await Product.create({
    title: d.title, slug: d.slug, brand: d.brand, categoryId: d.categoryId,
    images: d.image ? [d.image] : [], specs: d.specs, status: 'draft',
  });
  return { product, created: true };
}

// opts.throttleMs: min gap between rows (each row = 1 Cuelinks convert call). 200ms = 5/sec.
async function commit(csv, { throttleMs = 200 } = {}) {
  const rows = await validate(csv);
  const summary = { total: rows.length, productsCreated: 0, offersCreated: 0, offersUpdated: 0, inactive: 0, skipped: 0, failed: 0 };
  const results = [];
  let last = 0;
  for (const r of rows) {
    if (r.errors.length) { summary.skipped++; results.push({ row: r.row, status: 'skipped', errors: r.errors }); continue; }
    const wait = last + throttleMs - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const { product, created } = await upsertProduct(r.data);
      const res = await upsertOffer({
        productId: product._id, url: r.data.storeUrl, storeId: r.data.storeId,
        price: r.data.price, mrp: r.data.mrp, inStock: r.data.inStock, source: 'import',
      });
      if (res.code >= 400) {
        summary.failed++;
        results.push({ row: r.row, status: 'failed', message: res.body.message });
        continue;
      }
      if (created) summary.productsCreated++;
      if (res.body.created) summary.offersCreated++; else summary.offersUpdated++;
      if (res.body.offer.status !== 'active') summary.inactive++;
      results.push({ row: r.row, status: res.body.created ? 'created' : 'updated', slug: product.slug, offerStatus: res.body.offer.status, ...(res.body.warning ? { warning: res.body.warning } : {}) });
    } catch (e) {
      summary.failed++;
      results.push({ row: r.row, status: 'failed', message: e.message });
    }
  }
  return { summary, results };
}

module.exports = { preview, commit, ImportError, TEMPLATE_HEADERS, MAX_ROWS };

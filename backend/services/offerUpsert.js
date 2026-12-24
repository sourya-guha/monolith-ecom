// W2 steps 3 and 5-8: offer upsert. Shared by the admin controller and CSV import.
const mongoose = require('mongoose');
const Offer = require('../models/Offer');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Category = require('../models/Category');
const cuelinks = require('./cuelinks');
const { normaliseStoreUrl, domainCandidates } = require('./url');
const { recomputeProduct, recordPriceChange } = require('./pricing');
const { uniqueSlug } = require('./slug');
const { invalidateCatalog } = require('../utils/cache');

const bad = (message, field, status = 400) => ({ code: status, body: { message, ...(field ? { field } : {}) } });
const numOrNull = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

async function findStore(url, storeId) {
  if (storeId) return Store.findById(storeId);
  for (const d of domainCandidates(url)) {
    const s = await Store.findOne({ domain: d });
    if (s) return s;
  }
  return null;
}

async function resolveProduct(body) {
  if (body.productId) {
    if (!mongoose.isValidObjectId(body.productId)) return { error: ['productId is invalid', 'productId', 400] };
    const p = await Product.findById(body.productId);
    return p ? { product: p } : { error: ['Product not found', 'productId', 404] };
  }
  const d = body.product;
  if (!d || typeof d !== 'object') return { error: ['productId or product is required', 'productId', 400] };
  if (!d.title || !String(d.title).trim()) return { error: ['product.title is required', 'product.title', 400] };
  if (!d.categoryId || !mongoose.isValidObjectId(d.categoryId) || !(await Category.exists({ _id: d.categoryId, kind: { $ne: 'group' } }))) {
    return { error: ['product.categoryId must be an existing product type (not a group)', 'product.categoryId', 422] };
  }
  const slug = await uniqueSlug(`${d.brand || ''} ${d.title}`, (s) => Product.exists({ slug: s }));
  const product = await Product.create({
    title: String(d.title).trim(), slug, brand: d.brand, categoryId: d.categoryId,
    images: d.image ? [d.image] : [],
    status: body.publish === true ? 'published' : 'draft',
    publishedAt: body.publish === true ? new Date() : undefined,
  });
  return { product, created: true };
}

const present = (o) => ({ ...o.toObject(), goUrl: `/go/${o._id}` });

async function upsertOffer(b = {}) {
  {
    if (typeof b.url !== 'string' || !b.url.trim()) return bad('url is required', 'url');
    const price = numOrNull(b.price);
    if (price === null || !Number.isFinite(price) || price < 0) return bad('price must be a number >= 0', 'price');
    const mrp = numOrNull(b.mrp);
    if (mrp !== null && (!Number.isFinite(mrp) || mrp < 0)) return bad('mrp must be a number >= 0', 'mrp');
    let storeUrl;
    try {
      storeUrl = normaliseStoreUrl(b.url);
      if (!/^https?:$/.test(new URL(storeUrl).protocol)) throw new Error('protocol');
    } catch { return bad('url is not a valid http(s) URL', 'url'); }
    if (b.storeId && !mongoose.isValidObjectId(b.storeId)) return bad('storeId is invalid', 'storeId');

    const store = await findStore(storeUrl, b.storeId);
    if (!store) return bad('No store matches this URL. Sync campaigns or add the store first.', 'url', 422);

    const r = await resolveProduct(b);
    if (r.error) return bad(...r.error);
    const { product } = r;

    let affiliateUrl = null;
    let affiliated = false;
    let warning;
    try {
      const c = await cuelinks.convertLink(storeUrl);
      affiliateUrl = c.trackingUrl; affiliated = !!c.affiliated;
    } catch (e) { warning = `Link conversion failed: ${e.message}`; }

    const active = affiliated && store.linkable;
    const fields = {
      storeUrl, affiliateUrl, affiliated, price, mrp: mrp ?? undefined,
      inStock: b.inStock === undefined ? true : !!b.inStock,
      status: active ? 'active' : 'inactive',
      inactiveReason: active ? null : (affiliated ? 'store' : 'unaffiliated'),
      lastCheckedAt: new Date(), source: ['import', 'feed'].includes(b.source) ? b.source : 'manual',
    };

    const existing = await Offer.findOne({ productId: product._id, storeId: store._id });
    let offer;
    const created = !existing;
    if (existing) {
      const prev = { oldPrice: existing.price, oldInStock: existing.inStock };
      existing.set(fields);
      await existing.save();
      offer = existing;
      await recordPriceChange(offer, prev);
    } else {
      offer = await Offer.create({ productId: product._id, storeId: store._id, ...fields });
      await recordPriceChange(offer, {});
    }

    const updated = await recomputeProduct(product._id);
    await invalidateCatalog({ slugs: [product.slug], offerIds: [offer._id] });

    return { code: created ? 201 : 200, body: {
      offer: present(offer), created, productCreated: !!r.created,
      product: { id: product._id, slug: product.slug, status: product.status, lowestPrice: updated?.lowestPrice ?? null },
      live: active && product.status === 'published',
      ...(warning ? { warning } : {}),
      ...(!active ? { warning: warning || (affiliated ? 'Store is not linkable; saved as inactive' : 'Not affiliated; saved as inactive') } : {}),
    } };
  }
}

module.exports = { upsertOffer, findStore, numOrNull };



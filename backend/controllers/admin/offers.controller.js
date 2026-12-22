// W2 steps 5-8: offer upsert, update, delete.
const mongoose = require('mongoose');
const Offer = require('../../models/Offer');
const Store = require('../../models/Store');
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const cuelinks = require('../../services/cuelinks');
const { normaliseStoreUrl, domainCandidates } = require('../../services/url');
const { recomputeProduct, recordPriceChange } = require('../../services/pricing');
const { uniqueSlug } = require('../../services/slug');
const { invalidateCatalog } = require('../../utils/cache');

const bad = (res, message, field, status = 400) => res.status(status).json({ message, ...(field ? { field } : {}) });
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
  if (!d.categoryId || !mongoose.isValidObjectId(d.categoryId) || !(await Category.exists({ _id: d.categoryId }))) {
    return { error: ['product.categoryId must be an existing category', 'product.categoryId', 422] };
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

exports.upsert = async (req, res, next) => {
  try {
    const b = req.body || {};
    if (typeof b.url !== 'string' || !b.url.trim()) return bad(res, 'url is required', 'url');
    const price = numOrNull(b.price);
    if (price === null || !Number.isFinite(price) || price < 0) return bad(res, 'price must be a number >= 0', 'price');
    const mrp = numOrNull(b.mrp);
    if (mrp !== null && (!Number.isFinite(mrp) || mrp < 0)) return bad(res, 'mrp must be a number >= 0', 'mrp');
    let storeUrl;
    try {
      storeUrl = normaliseStoreUrl(b.url);
      if (!/^https?:$/.test(new URL(storeUrl).protocol)) throw new Error('protocol');
    } catch { return bad(res, 'url is not a valid http(s) URL', 'url'); }
    if (b.storeId && !mongoose.isValidObjectId(b.storeId)) return bad(res, 'storeId is invalid', 'storeId');

    const store = await findStore(storeUrl, b.storeId);
    if (!store) return bad(res, 'No store matches this URL. Sync campaigns or add the store first.', 'url', 422);

    const r = await resolveProduct(b);
    if (r.error) return bad(res, ...r.error);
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
      lastCheckedAt: new Date(), source: b.source === 'import' ? 'import' : 'manual',
    };

    const existing = await Offer.findOne({ productId: product._id, storeId: store._id });
    let offer;
    const created = !existing;
    if (existing) {
      const oldPrice = existing.price;
      existing.set(fields);
      await existing.save();
      offer = existing;
      await recordPriceChange(offer, oldPrice);
    } else {
      offer = await Offer.create({ productId: product._id, storeId: store._id, ...fields });
      await recordPriceChange(offer, null);
    }

    const updated = await recomputeProduct(product._id);
    await invalidateCatalog({ slugs: [product.slug], offerIds: [offer._id] });

    res.status(created ? 201 : 200).json({
      offer: present(offer), created, productCreated: !!r.created,
      product: { id: product._id, slug: product.slug, status: product.status, lowestPrice: updated?.lowestPrice ?? null },
      live: active && product.status === 'published',
      ...(warning ? { warning } : {}),
      ...(!active ? { warning: warning || (affiliated ? 'Store is not linkable; saved as inactive' : 'Not affiliated; saved as inactive') } : {}),
    });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, 'Offer not found', null, 404);
    const offer = await Offer.findById(req.params.id);
    if (!offer) return bad(res, 'Offer not found', null, 404);
    const b = req.body || {};
    const oldPrice = offer.price;
    if (b.price !== undefined) {
      const p = Number(b.price);
      if (!Number.isFinite(p) || p < 0) return bad(res, 'price must be a number >= 0', 'price');
      offer.price = p; offer.lastCheckedAt = new Date();
    }
    if (b.mrp !== undefined) {
      const m = numOrNull(b.mrp);
      if (m !== null && (!Number.isFinite(m) || m < 0)) return bad(res, 'mrp must be a number >= 0', 'mrp');
      offer.mrp = m ?? undefined;
    }
    if (b.inStock !== undefined) { offer.inStock = !!b.inStock; offer.lastCheckedAt = new Date(); }
    if (b.status !== undefined) {
      if (!['active', 'inactive'].includes(b.status)) return bad(res, 'status must be active or inactive', 'status');
      if (b.status === 'active') {
        const store = await Store.findById(offer.storeId);
        if (!offer.affiliated || !store || !store.linkable) return bad(res, 'Offer needs an affiliated link and a linkable store to be active', 'status', 422);
        offer.status = 'active'; offer.inactiveReason = null; offer.lastCheckedAt = new Date();
      } else { offer.status = 'inactive'; offer.inactiveReason = 'manual'; }
    }
    await offer.save();
    await recordPriceChange(offer, oldPrice);
    const product = await recomputeProduct(offer.productId);
    await invalidateCatalog({ slugs: [product?.slug], offerIds: [offer._id] });
    res.json({ offer: present(offer) });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, 'Offer not found', null, 404);
    const offer = await Offer.findByIdAndDelete(req.params.id);
    if (!offer) return bad(res, 'Offer not found', null, 404);
    const product = await recomputeProduct(offer.productId);
    await invalidateCatalog({ slugs: [product?.slug], offerIds: [offer._id] });
    res.json({ success: true });
  } catch (err) { next(err); }
};

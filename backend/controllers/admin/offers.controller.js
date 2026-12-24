// W2 steps 5-8: offer upsert, update, delete.
const mongoose = require('mongoose');
const Offer = require('../../models/Offer');
const Store = require('../../models/Store');
const { upsertOffer } = require('../../services/offerUpsert');
const { recomputeProduct, recordPriceChange } = require('../../services/pricing');
const { invalidateCatalog } = require('../../utils/cache');

const bad = (res, message, field, status = 400) => res.status(status).json({ message, ...(field ? { field } : {}) });
const numOrNull = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

const present = (o) => ({ ...o.toObject(), goUrl: `/go/${o._id}` });

exports.upsert = async (req, res, next) => {
  try {
    const r = await upsertOffer(req.body || {});
    res.status(r.code).json(r.body);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(res, 'Offer not found', null, 404);
    const offer = await Offer.findById(req.params.id);
    if (!offer) return bad(res, 'Offer not found', null, 404);
    const b = req.body || {};
    const prev = { oldPrice: offer.price, oldInStock: offer.inStock };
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
    await recordPriceChange(offer, prev);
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

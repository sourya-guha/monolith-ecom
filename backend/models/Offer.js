const mongoose = require('mongoose');

const offerSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
  storeUrl: { type: String, required: true }, // original, normalised
  affiliateUrl: String, // Cuelinks tracking_url
  affiliated: { type: Boolean, default: false },
  price: { type: Number, required: true, min: 0 },
  mrp: Number,
  inStock: { type: Boolean, default: true },
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['active', 'inactive', 'stale'], default: 'inactive' },
  // why an inactive offer is inactive; only 'store' ones are auto-reactivated by the campaign sync,
  // 'gone' ones (missing from the store feed 3 runs in a row) by the price refresh when they reappear
  inactiveReason: { type: String, enum: ['manual', 'store', 'unaffiliated', 'gone', null], default: null },
  // consecutive successful feed fetches that lacked this offer (FR-33)
  missingCount: { type: Number, default: 0 },
  // a >70% price jump waiting for an admin (FR-32); the offer keeps its old price meanwhile
  pendingPrice: {
    type: new mongoose.Schema({ price: Number, mrp: Number, inStock: Boolean, seenAt: Date }, { _id: false }),
    default: null,
  },
  lastCheckedAt: Date,
  source: { type: String, enum: ['manual', 'import', 'feed'], default: 'manual' },
}, { timestamps: true });

offerSchema.index({ productId: 1, storeId: 1 }, { unique: true });
offerSchema.index({ storeId: 1 });
offerSchema.index({ status: 1, lastCheckedAt: 1 });

module.exports = mongoose.model('Offer', offerSchema);

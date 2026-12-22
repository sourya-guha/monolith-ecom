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
  // why an inactive offer is inactive; only 'store' ones are auto-reactivated by the campaign sync
  inactiveReason: { type: String, enum: ['manual', 'store', 'unaffiliated', null], default: null },
  lastCheckedAt: Date,
  source: { type: String, enum: ['manual', 'import', 'feed'], default: 'manual' },
}, { timestamps: true });

offerSchema.index({ productId: 1, storeId: 1 }, { unique: true });
offerSchema.index({ storeId: 1 });
offerSchema.index({ status: 1, lastCheckedAt: 1 });

module.exports = mongoose.model('Offer', offerSchema);

const mongoose = require('mongoose');

// A label fact the parser was unsure of, or that conflicts with a value already saved (FR-51).
// `snippet` is the one label row the parser matched (≤ 160 chars), never the store's description.
const factReviewSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  key: { type: String, required: true },
  value: mongoose.Schema.Types.Mixed,
  snippet: { type: String, maxlength: 160 },
  url: String,
  reason: { type: String, enum: ['low-confidence', 'conflict'], required: true },
  status: { type: String, enum: ['open', 'accepted', 'rejected'], default: 'open' },
}, { timestamps: true });

factReviewSchema.index({ status: 1, createdAt: -1 });
factReviewSchema.index({ productId: 1, key: 1, status: 1 });

module.exports = mongoose.model('FactReview', factReviewSchema);

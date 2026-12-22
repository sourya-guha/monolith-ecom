const mongoose = require('mongoose');

const priceHistorySchema = new mongoose.Schema({
  offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  price: { type: Number, required: true },
  at: { type: Date, default: Date.now },
});

priceHistorySchema.index({ productId: 1, at: 1 });
priceHistorySchema.index({ offerId: 1, at: 1 });

module.exports = mongoose.model('PriceHistory', priceHistorySchema);

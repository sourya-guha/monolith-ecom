const mongoose = require('mongoose');

const priceHistorySchema = new mongoose.Schema({
  offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' }, // missing on pre-v2 rows: the history API fills it from the offer
  price: { type: Number, required: true },
  inStock: { type: Boolean, default: true },
  at: { type: Date, default: Date.now },
});

priceHistorySchema.index({ productId: 1, at: 1 });
priceHistorySchema.index({ offerId: 1, at: 1 });

module.exports = mongoose.model('PriceHistory', priceHistorySchema);

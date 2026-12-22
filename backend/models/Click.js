const mongoose = require('mongoose');

// _id doubles as the Cuelinks subId.
const clickSchema = new mongoose.Schema({
  offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
  page: String,
  ipHash: String,
  ua: String,
  isBot: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

clickSchema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 });
clickSchema.index({ productId: 1, createdAt: -1 });
clickSchema.index({ storeId: 1, createdAt: -1 });

module.exports = mongoose.model('Click', clickSchema);

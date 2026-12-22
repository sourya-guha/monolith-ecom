const mongoose = require('mongoose');

const conversionSchema = new mongoose.Schema({
  cuelinksTxnId: { type: String, required: true, unique: true },
  campaignId: Number,
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
  subId: String,
  clickId: { type: mongoose.Schema.Types.ObjectId, ref: 'Click' },
  status: String,
  saleAmount: Number,
  commission: Number,
  currency: { type: String, default: 'INR' },
  transactionDate: Date,
  raw: mongoose.Schema.Types.Mixed,
}, { timestamps: { createdAt: false, updatedAt: true } });

conversionSchema.index({ transactionDate: -1 });
conversionSchema.index({ storeId: 1, transactionDate: -1 });
conversionSchema.index({ clickId: 1 });

module.exports = mongoose.model('Conversion', conversionSchema);

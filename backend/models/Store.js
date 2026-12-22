const mongoose = require('mongoose');

const storeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  domain: { type: String, required: true, unique: true, lowercase: true, trim: true },
  logo: String,
  cuelinks: {
    campaignId: { type: Number },
    accessStatus: { type: String, default: 'unknown' }, // open|approved|pending|rejected|missing|...
    payout: Number,
    payoutType: String,
    cookieDuration: Number, // hours
    epc7d: Number,
    epc90d: Number,
    deeplinkAllowed: Boolean,
    subIdsAllowed: Boolean,
    syncedAt: Date,
  },
  active: { type: Boolean, default: true }, // admin override
  notes: String,
}, { timestamps: true });

// Unique only when a campaignId is present (manual stores have none).
storeSchema.index({ 'cuelinks.campaignId': 1 }, {
  unique: true,
  partialFilterExpression: { 'cuelinks.campaignId': { $type: 'number' } },
});

storeSchema.virtual('linkable').get(function () {
  const s = this.cuelinks && this.cuelinks.accessStatus;
  return !!this.active && (s === 'open' || s === 'approved');
});
storeSchema.set('toJSON', { virtuals: true });
storeSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Store', storeSchema);

const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  brand: { type: String, trim: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  images: [String],
  summary: String,
  description: String, // markdown
  specs: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} }, // keys from Category.specFields
  goals: [String],
  tags: [String],
  scores: { type: Map, of: Number, default: {} }, // sub-scores 0-100
  sanaviaScore: Number,
  pros: [String],
  cons: [String],
  whoFor: String,
  supplement: {
    servingSizeG: Number,
    servingsPerPack: Number,
    proteinPerServingG: Number,
    fssaiLicense: String,
    labTested: Boolean,
  },
  certifications: [String],
  // denormalised from offers (services/pricing.js)
  lowestPrice: Number,
  lowestOfferId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer' },
  offerCount: { type: Number, default: 0 },
  valueMetric: Number,
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  publishedAt: Date,
  // Computed (FR-46 thin-page rule, services/categoryTree.js#recomputeIndexable): false → noindex, not in sitemap.
  indexable: { type: Boolean, default: true },
}, { timestamps: true });

productSchema.index({ categoryId: 1, status: 1, lowestPrice: 1 });
productSchema.index({ categoryId: 1, sanaviaScore: -1 });
productSchema.index({ goals: 1 });
productSchema.index({ brand: 1 });
productSchema.index({ title: 'text', brand: 'text' });

module.exports = mongoose.model('Product', productSchema);

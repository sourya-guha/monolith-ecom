const mongoose = require('mongoose');

// Where a spec value came from: L = the product's label panel, E4 = independent test, admin = typed in.
const factSourceSchema = new mongoose.Schema({
  level: { type: String, enum: ['L', 'E4', 'admin'], required: true },
  url: String,
  at: { type: Date, default: Date.now },
}, { _id: false });

// A listing in an independent registry (validated BP list, IFOS, Informed Sport, NSF, USP, lab test).
const verificationSchema = new mongoose.Schema({
  registry: { type: String, enum: ['stride-bp', 'ifos', 'informed-sport', 'nsf', 'usp', 'lab-test'], required: true },
  status: { type: String, enum: ['listed', 'passed', 'failed'], required: true },
  url: String,
  checkedAt: { type: Date, default: Date.now },
}, { _id: false });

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
  // v2 facts (FR-50, FR-51, FR-51a, FR-54). The store's product text is never stored: only its hash.
  sourceHash: String, // sha1 of the store text the label facts were read from
  factSources: { type: Map, of: factSourceSchema, default: {} }, // spec key -> where that fact came from
  verifications: [verificationSchema],
  scoreCoverage: Number, // 0-1: share of score weight that had data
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

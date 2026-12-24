const mongoose = require('mongoose');

const specFieldSchema = new mongoose.Schema({
  key: { type: String, required: true },
  label: { type: String, required: true },
  type: { type: String, enum: ['number', 'bool', 'enum', 'text'], default: 'text' },
  unit: String,
  enumValues: [String],
  filterable: { type: Boolean, default: false },
  compareBetter: { type: String, enum: ['high', 'low'] },
}, { _id: false });

const scoreConfigSchema = new mongoose.Schema({
  key: { type: String, required: true },
  label: { type: String, required: true },
  weight: { type: Number, default: 1 },
  source: { type: String, enum: ['manual', 'computed'], default: 'manual' },
  specKey: String, // computed only: the specField it scores (defaults to a match on key)
  // v2 (FR-53, design W10). No method = v1 behaviour (source decides).
  method: { type: String, enum: ['percentile', 'value', 'lookup', 'bool', 'target', 'manual'] },
  params: mongoose.Schema.Types.Mixed, // lookup table, target range, better, missingAs, verifiedBy…
  reference: { id: String, title: String, url: String }, // evidence entry: why this factor matters
}, { _id: false });

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
  icon: String,
  intro: String,
  faq: [{ _id: false, q: String, a: String }],
  specFields: [specFieldSchema],
  scoreConfig: [scoreConfigSchema],
  valueMetric: {
    key: { type: String, enum: ['pricePerServing', 'pricePerGramProtein', null], default: null },
    label: String,
  },
  goals: [String],
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
  // v2 category tree (W8, FR-40 to FR-46). Groups hold types; products belong to types only.
  kind: { type: String, enum: ['group', 'type'], default: 'type' },
  tier: { type: Number, enum: [1, 2], default: 1 }, // 2 = noindex, labelled section
  // Computed by services/categoryTree.js#recomputeVisibility (never set by hand).
  visible: { type: Boolean }, // unset = never computed yet: treated as visible (public queries use $ne:false)
  productCount: { type: Number, default: 0 }, // published products (type) or sum of visible types (group)
  minPrice: { type: Number, default: null }, // lowest lowestPrice in the type, for "from ₹X"
  scoring: {
    status: { type: String, enum: ['none', 'draft', 'approved'], default: 'none' },
    sheet: String, // repo path of the scoring sheet
    approvedAt: Date,
  },
  picks: [{
    _id: false,
    key: { type: String, required: true },
    label: String,
    rank: { type: String, enum: ['score', 'value', 'quality', 'popularity'], default: 'score' },
    filter: { type: mongoose.Schema.Types.Mixed, default: undefined }, // spec equality, e.g. { proteinSource: ['pea'] }
  }],
}, { timestamps: true });

categorySchema.index({ parentId: 1, order: 1 });

module.exports = mongoose.model('Category', categorySchema);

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
}, { timestamps: true });

module.exports = mongoose.model('Category', categorySchema);

const mongoose = require('mongoose');

const articleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  body: String, // markdown
  cover: String,
  excerpt: String,
  author: { name: String, bio: String, credentials: String },
  reviewedBy: String,
  productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
  tags: [String],
  sources: [{ _id: false, title: String, url: String }],
  seo: { title: String, description: String },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  publishedAt: Date,
}, { timestamps: true });

articleSchema.index({ status: 1, publishedAt: -1 });
articleSchema.index({ categoryId: 1, status: 1 });

module.exports = mongoose.model('Article', articleSchema);

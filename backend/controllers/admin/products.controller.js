const mongoose = require('mongoose');
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const Offer = require('../../models/Offer');
const PriceHistory = require('../../models/PriceHistory');
const { uniqueSlug, slugify } = require('../../services/slug');
const { flaggedWords } = require('../../services/claimGuard');
const { recomputeProduct } = require('../../services/pricing');
const { recomputeCategoryScores } = require('../../services/scoring');
const { invalidateCatalog } = require('../../utils/cache');

const str = { type: 'string' };
const strs = { type: 'array', items: str, max: 50 };
exports.schema = {
  title: { type: 'string', required: true, min: 2, max: 200 },
  slug: { type: 'string', max: 200 },
  brand: { type: 'string', max: 100 },
  categoryId: { type: 'objectId', required: true },
  images: { type: 'array', items: { type: 'url' }, max: 12 },
  summary: { type: 'string', max: 500 },
  description: { type: 'string', max: 50000, trim: false },
  specs: { type: 'object' },
  goals: strs, tags: strs, pros: strs, cons: strs, certifications: strs,
  scores: { type: 'object', of: { type: 'number', min: 0, max: 100 } },
  whoFor: { type: 'string', max: 500 },
  supplement: { type: 'object' },
  status: { type: 'enum', values: ['draft', 'published'] },
};

const CLAIM_FIELDS = ['title', 'summary', 'description', 'whoFor', 'pros', 'cons'];
function claimWarnings(p) {
  const out = [];
  for (const f of CLAIM_FIELDS) {
    const words = flaggedWords(Array.isArray(p[f]) ? p[f].join(' . ') : p[f]);
    if (words.length) out.push({ field: f, words });
  }
  return out;
}

const notFound = (res) => res.status(404).json({ message: 'Product not found' });
const okId = (id) => mongoose.isValidObjectId(id) && /^[a-f0-9]{24}$/i.test(id);

async function afterSave(product, oldCategoryId) {
  await recomputeProduct(product._id);
  const cats = new Set([String(product.categoryId)]);
  if (oldCategoryId) cats.add(String(oldCategoryId));
  for (const c of cats) await recomputeCategoryScores(c);
  await invalidateCatalog({ slugs: [product.slug] });
}

exports.list = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 30);
    const f = {};
    if (['draft', 'published'].includes(req.query.status)) f.status = req.query.status;
    if (okId(req.query.categoryId)) f.categoryId = req.query.categoryId;
    if (req.query.q) f.title = new RegExp(String(req.query.q).slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [items, total] = await Promise.all([
      Product.find(f).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(f),
    ]);
    res.json({ items, page, total, totalPages: Math.ceil(total / limit) });
  } catch (err) { next(err); }
};

exports.get = async (req, res, next) => {
  try {
    if (!okId(req.params.id)) return notFound(res);
    const product = await Product.findById(req.params.id).lean();
    if (!product) return notFound(res);
    const offers = await Offer.find({ productId: product._id }).populate('storeId', 'name slug logo').sort({ price: 1 }).lean();
    res.json({ product, offers: offers.map((o) => ({ ...o, goUrl: `/go/${o._id}` })), claimWarnings: claimWarnings(product) });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const b = req.body;
    if (!(await Category.exists({ _id: b.categoryId, kind: { $ne: 'group' } }))) return res.status(422).json({ message: 'Category not found (products go in a type, not a group)', field: 'categoryId' });
    const slug = b.slug ? slugify(b.slug) : await uniqueSlug(`${b.brand || ''} ${b.title}`, (s) => Product.exists({ slug: s }));
    if (b.slug && await Product.exists({ slug })) return res.status(409).json({ message: 'Slug already in use', field: 'slug' });
    const product = await Product.create({ ...b, slug, publishedAt: b.status === 'published' ? new Date() : undefined });
    await afterSave(product);
    res.status(201).json({ product: await Product.findById(product._id).lean(), claimWarnings: claimWarnings(b) });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    if (!okId(req.params.id)) return notFound(res);
    const product = await Product.findById(req.params.id);
    if (!product) return notFound(res);
    const b = req.body;
    if (b.categoryId && !(await Category.exists({ _id: b.categoryId, kind: { $ne: 'group' } }))) return res.status(422).json({ message: 'Category not found (products go in a type, not a group)', field: 'categoryId' });
    const oldSlug = product.slug;
    const oldCategory = product.categoryId;
    if (b.slug) {
      b.slug = slugify(b.slug);
      if (b.slug !== product.slug && await Product.exists({ slug: b.slug })) return res.status(409).json({ message: 'Slug already in use', field: 'slug' });
    }
    if (b.status === 'published' && !product.publishedAt) b.publishedAt = new Date();
    product.set(b);
    await product.save();
    await afterSave(product, String(oldCategory) === String(product.categoryId) ? null : oldCategory);
    if (oldSlug !== product.slug) await invalidateCatalog({ slugs: [oldSlug] });
    res.json({ product: await Product.findById(product._id).lean(), claimWarnings: claimWarnings(product) });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    if (!okId(req.params.id)) return notFound(res);
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return notFound(res);
    const offerIds = await Offer.find({ productId: product._id }).distinct('_id');
    await Promise.all([Offer.deleteMany({ productId: product._id }), PriceHistory.deleteMany({ productId: product._id })]);
    await recomputeCategoryScores(product.categoryId);
    await invalidateCatalog({ slugs: [product.slug], offerIds });
    res.json({ success: true });
  } catch (err) { next(err); }
};

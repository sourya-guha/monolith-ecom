const mongoose = require('mongoose');
const Category = require('../../models/Category');
const Product = require('../../models/Product');
const { uniqueSlug, slugify } = require('../../services/slug');
const { invalidateCatalog } = require('../../utils/cache');

const strs = { type: 'array', items: { type: 'string' }, max: 50 };
exports.schema = {
  name: { type: 'string', required: true, min: 2, max: 100 },
  slug: { type: 'string', max: 100 },
  parentId: { type: 'objectId', nullable: true },
  icon: { type: 'string', max: 100 },
  intro: { type: 'string', max: 5000 },
  faq: { type: 'array', max: 30 },
  specFields: { type: 'array', max: 60 },
  scoreConfig: { type: 'array', max: 20 },
  valueMetric: { type: 'object' },
  goals: strs,
  active: { type: 'boolean' },
  order: { type: 'number' },
};

const okId = (id) => mongoose.isValidObjectId(id) && /^[a-f0-9]{24}$/i.test(id);
const notFound = (res) => res.status(404).json({ message: 'Category not found' });

exports.list = async (req, res, next) => {
  try {
    const items = await Category.find().sort({ order: 1, name: 1 }).lean();
    const counts = await Product.aggregate([{ $group: { _id: '$categoryId', n: { $sum: 1 } } }]);
    const m = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({ items: items.map((c) => ({ ...c, productCount: m.get(String(c._id)) || 0 })) });
  } catch (err) { next(err); }
};

exports.get = async (req, res, next) => {
  try {
    const c = okId(req.params.id) && await Category.findById(req.params.id).lean();
    if (!c) return notFound(res);
    res.json({ category: c });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : await uniqueSlug(b.name, (s) => Category.exists({ slug: s }));
    if (b.slug && await Category.exists({ slug })) return res.status(409).json({ message: 'Slug already in use', field: 'slug' });
    const category = await Category.create({ ...b, slug });
    await invalidateCatalog();
    res.status(201).json({ category });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const c = okId(req.params.id) && await Category.findById(req.params.id);
    if (!c) return notFound(res);
    const b = req.body;
    if (b.slug) {
      b.slug = slugify(b.slug);
      if (b.slug !== c.slug && await Category.exists({ slug: b.slug })) return res.status(409).json({ message: 'Slug already in use', field: 'slug' });
    }
    if (b.parentId && String(b.parentId) === String(c._id)) return res.status(400).json({ message: 'A category cannot be its own parent', field: 'parentId' });
    c.set(b);
    await c.save();
    await invalidateCatalog();
    res.json({ category: c });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const c = okId(req.params.id) && await Category.findById(req.params.id);
    if (!c) return notFound(res);
    const [products, children] = await Promise.all([Product.countDocuments({ categoryId: c._id }), Category.countDocuments({ parentId: c._id })]);
    if (products || children) return res.status(409).json({ message: `Category still has ${products} product(s) and ${children} sub-categor(ies)` });
    await c.deleteOne();
    await invalidateCatalog();
    res.json({ success: true });
  } catch (err) { next(err); }
};

const mongoose = require('mongoose');
const Article = require('../../models/Article');
const { uniqueSlug, slugify } = require('../../services/slug');
const { flaggedWords } = require('../../services/claimGuard');
const { invalidateCatalog } = require('../../utils/cache');

exports.schema = {
  title: { type: 'string', required: true, min: 2, max: 200 },
  slug: { type: 'string', max: 200 },
  body: { type: 'string', max: 200000, trim: false },
  cover: { type: 'string', max: 500 },
  excerpt: { type: 'string', max: 500 },
  author: { type: 'object' },
  reviewedBy: { type: 'string', max: 200 },
  productIds: { type: 'array', items: { type: 'objectId' }, max: 50 },
  categoryId: { type: 'objectId' },
  tags: { type: 'array', items: { type: 'string' }, max: 30 },
  seo: { type: 'object' },
  sources: {
    type: 'array', max: 20,
    items: { type: 'object', shape: { title: { type: 'string', max: 300 }, url: { type: 'url', required: true } } },
  },
  status: { type: 'enum', values: ['draft', 'published'] },
};

const okId = (id) => mongoose.isValidObjectId(id) && /^[a-f0-9]{24}$/i.test(id);
const notFound = (res) => res.status(404).json({ message: 'Article not found' });
const claimWarnings = (a) => ['title', 'excerpt', 'body']
  .map((field) => ({ field, words: flaggedWords(a[field]) })).filter((x) => x.words.length);

exports.list = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const f = ['draft', 'published'].includes(req.query.status) ? { status: req.query.status } : {};
    const [items, total] = await Promise.all([
      Article.find(f).select('-body').sort({ updatedAt: -1 }).skip((page - 1) * 30).limit(30).lean(),
      Article.countDocuments(f),
    ]);
    res.json({ items, page, total, totalPages: Math.ceil(total / 30) });
  } catch (err) { next(err); }
};

exports.get = async (req, res, next) => {
  try {
    const a = okId(req.params.id) && await Article.findById(req.params.id).lean();
    if (!a) return notFound(res);
    res.json({ article: a, claimWarnings: claimWarnings(a) });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const b = req.body;
    const slug = b.slug ? slugify(b.slug) : await uniqueSlug(b.title, (s) => Article.exists({ slug: s }));
    if (b.slug && await Article.exists({ slug })) return res.status(409).json({ message: 'Slug already in use', field: 'slug' });
    const article = await Article.create({ ...b, slug, publishedAt: b.status === 'published' ? new Date() : undefined });
    await invalidateCatalog();
    res.status(201).json({ article, claimWarnings: claimWarnings(article) });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const a = okId(req.params.id) && await Article.findById(req.params.id);
    if (!a) return notFound(res);
    const b = req.body;
    if (b.slug) {
      b.slug = slugify(b.slug);
      if (b.slug !== a.slug && await Article.exists({ slug: b.slug })) return res.status(409).json({ message: 'Slug already in use', field: 'slug' });
    }
    if (b.status === 'published' && !a.publishedAt) b.publishedAt = new Date();
    a.set(b);
    await a.save();
    await invalidateCatalog();
    res.json({ article: a, claimWarnings: claimWarnings(a) });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const a = okId(req.params.id) && await Article.findByIdAndDelete(req.params.id);
    if (!a) return notFound(res);
    await invalidateCatalog();
    res.json({ success: true });
  } catch (err) { next(err); }
};

// Public catalog API (design §4). Only status:'published' products are visible.
const mongoose = require('mongoose');
const Category = require('../../models/Category');
const Product = require('../../models/Product');
const Offer = require('../../models/Offer');
const Store = require('../../models/Store');
const PriceHistory = require('../../models/PriceHistory');
const Article = require('../../models/Article');
const { getCache, setCache } = require('../../utils/cache');
const { priceStats, priceBadges } = require('../../services/priceStats');

const PAGE_SIZE = 24;
const isId = (v) => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const goUrl = (offerId) => `/go/${offerId}`;
const num = (v) => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};
const list = (v) => (v === undefined ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean));

async function cached(key, ttl, build) {
  const hit = await getCache(key);
  if (hit) return hit;
  const data = await build();
  if (data) await setCache(key, data, ttl);
  return data;
}

// ---- Categories ----
exports.categories = async (req, res, next) => {
  try {
    const data = await cached('listing:categories', 300, async () => {
      const all = await Category.find({ active: true, visible: { $ne: false } }).sort({ order: 1, name: 1 }).lean();
      const byId = new Map(all.map((c) => [String(c._id), { ...c, children: [] }]));
      const roots = [];
      for (const c of byId.values()) {
        const parent = c.parentId && byId.get(String(c.parentId));
        (parent ? parent.children : roots).push(c);
      }
      return { items: roots };
    });
    res.json(data);
  } catch (err) { next(err); }
};

// ---- Stores (finder store filter): stores with at least one active offer ----
exports.stores = async (req, res, next) => {
  try {
    const data = await cached('listing:stores', 300, async () => {
      const ids = await Offer.find({ status: 'active' }).distinct('storeId');
      const items = await Store.find({ _id: { $in: ids }, active: { $ne: false } }).select('name slug logo').sort({ name: 1 }).lean();
      return { items: items.map((s) => ({ name: s.name, slug: s.slug, logo: s.logo || null })) };
    });
    res.json(data);
  } catch (err) { next(err); }
};

// ---- Listing ----
async function categoryIds(slug) {
  const cat = await Category.findOne({ slug: String(slug).toLowerCase(), active: true, visible: { $ne: false } }).lean();
  if (!cat) return null;
  const kids = await Category.find({ parentId: cat._id, active: true, visible: { $ne: false } }).distinct('_id');
  return [cat._id, ...kids];
}

// `min:x`, `max:y` or both (`min:x,max:y`) for number specs; otherwise an exact value.
function specCondition(raw) {
  const range = {};
  for (const part of String(raw).split(',')) {
    const m = /^(min|max):(-?\d+(\.\d+)?)$/.exec(part.trim());
    if (!m) { Object.keys(range).forEach((k) => delete range[k]); break; }
    range[m[1] === 'min' ? '$gte' : '$lte'] = Number(m[2]);
  }
  if (Object.keys(range).length) return range;
  if (raw === 'true' || raw === 'false') return { $in: [raw === 'true', raw] };
  const n = num(raw);
  return n !== undefined ? { $in: [n, raw] } : raw;
}

// Builds the Mongo filter. `skip` lists filter groups to leave out (for facet counts).
async function buildFilter(q, skip = []) {
  const and = [{ status: 'published' }];
  if (q.category) {
    const ids = await categoryIds(q.category);
    if (!ids) return null;
    and.push({ categoryId: { $in: ids } });
  }
  if (q.goal) and.push({ goals: { $in: list(q.goal) } });
  if (!skip.includes('price')) {
    const min = num(q.minPrice); const max = num(q.maxPrice);
    if (min !== undefined || max !== undefined) {
      and.push({ lowestPrice: { ...(min !== undefined ? { $gte: min } : {}), ...(max !== undefined ? { $lte: max } : {}) } });
    }
  }
  if (q.brand && !skip.includes('brand')) and.push({ brand: { $in: list(q.brand) } });
  if (q.store) {
    const stores = await Store.find({ slug: { $in: list(q.store).map((s) => s.toLowerCase()) } }).distinct('_id');
    const pids = await Offer.find({ storeId: { $in: stores }, status: 'active' }).distinct('productId');
    and.push({ _id: { $in: pids } });
  }
  if (q.inStock === 'true') and.push({ lowestPrice: { $ne: null } });
  for (const [k, v] of Object.entries(q)) {
    if (k.startsWith('spec.') && k.length > 5 && typeof v === 'string') {
      and.push({ [`specs.${k.slice(5).replace(/[^\w-]/g, '')}`]: specCondition(v) });
    }
  }
  if (q.q) and.push({ $text: { $search: String(q.q).slice(0, 100) } });
  return { $and: and };
}

const SORTS = {
  score: { sanaviaScore: -1, _id: 1 },
  value: { _nullLast: 1, valueMetric: 1, _id: 1 },
  price_asc: { _nullLast: 1, lowestPrice: 1, _id: 1 },
  price_desc: { lowestPrice: -1, _id: 1 },
  newest: { publishedAt: -1, _id: -1 },
};

async function toCards(products) {
  if (!products.length) return [];
  const cats = await Category.find({ _id: { $in: products.map((p) => p.categoryId) } }).lean();
  const catMap = new Map(cats.map((c) => [String(c._id), c]));
  const offers = await Offer.find({ _id: { $in: products.map((p) => p.lowestOfferId).filter(Boolean) } })
    .populate('storeId', 'name slug logo').lean();
  const offerMap = new Map(offers.map((o) => [String(o._id), o]));
  const badges = await priceBadgesFor(products);
  return products.map((p) => {
    const cat = catMap.get(String(p.categoryId));
    const o = p.lowestOfferId && offerMap.get(String(p.lowestOfferId));
    const specs = p.specs instanceof Map ? Object.fromEntries(p.specs) : (p.specs || {});
    const keySpecs = ((cat && cat.specFields) || []).filter((f) => f.filterable && specs[f.key] != null).slice(0, 4)
      .map((f) => ({ key: f.key, label: f.label, unit: f.unit, value: specs[f.key] }));
    return {
      id: p._id,
      title: p.title, slug: p.slug, brand: p.brand, image: (p.images || [])[0] || null,
      category: cat ? { name: cat.name, slug: cat.slug } : null,
      sanaviaScore: p.sanaviaScore ?? null, keySpecs,
      valueMetric: p.valueMetric ?? null, valueMetricLabel: cat?.valueMetric?.label || null,
      lowestPrice: p.lowestPrice ?? null, offerCount: p.offerCount || 0,
      mrp: o?.mrp ?? null,
      store: o && o.storeId ? { name: o.storeId.name, slug: o.storeId.slug, logo: o.storeId.logo } : null,
      goUrl: o ? goUrl(o._id) : null,
      priceBadge: badges.get(String(p._id)) || null,
    };
  });
}

exports.products = async (req, res, next) => {
  try {
    const q = req.query;
    const sort = SORTS[q.sort] ? q.sort : 'score';
    const page = Math.max(1, parseInt(q.page, 10) || 1);
    const key = `listing:products:${JSON.stringify(Object.keys(q).sort().map((k) => [k, q[k]]))}`;
    const data = await cached(key, 120, async () => {
      const filter = await buildFilter(q);
      if (!filter) return { items: [], page, totalPages: 0, total: 0, facets: { brands: [], priceRange: { min: null, max: null } } };
      const sortSpec = SORTS[sort];
      const pipeline = [
        { $match: filter },
        { $addFields: { _nullLast: { $cond: [{ $eq: [{ $ifNull: [`$${sort === 'value' ? 'valueMetric' : 'lowestPrice'}`, null] }, null] }, 1, 0] } } },
        { $sort: sortSpec },
      ];
      const [rows, totalArr] = await Promise.all([
        Product.aggregate([...pipeline, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }]),
        Product.aggregate([{ $match: filter }, { $count: 'n' }]),
      ]);
      const total = totalArr[0]?.n || 0;
      const brandFilter = await buildFilter(q, ['brand']);
      const priceFilter = await buildFilter(q, ['price']);
      const [brands, price] = await Promise.all([
        Product.aggregate([{ $match: brandFilter }, { $match: { brand: { $nin: [null, ''] } } },
          { $group: { _id: '$brand', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 50 }]),
        Product.aggregate([{ $match: priceFilter }, { $match: { lowestPrice: { $ne: null } } },
          { $group: { _id: null, min: { $min: '$lowestPrice' }, max: { $max: '$lowestPrice' } } }]),
      ]);
      return {
        items: await toCards(rows), page, total, totalPages: Math.ceil(total / PAGE_SIZE),
        facets: {
          brands: brands.map((b) => ({ name: b._id, count: b.count })),
          priceRange: { min: price[0]?.min ?? null, max: price[0]?.max ?? null },
        },
      };
    });
    res.json(data);
  } catch (err) { next(err); }
};

// ---- Detail ----
async function activeOffers(productId) {
  const offers = await Offer.find({ productId, status: 'active' }).populate('storeId', 'name slug logo active').sort({ price: 1 }).lean();
  const live = offers.filter((o) => o.storeId && o.storeId.active !== false);
  const best = live.find((o) => o.inStock);
  return live.map((o) => ({
    id: o._id,
    store: { name: o.storeId.name, slug: o.storeId.slug, logo: o.storeId.logo },
    price: o.price, mrp: o.mrp ?? null, inStock: o.inStock, lastCheckedAt: o.lastCheckedAt || null,
    discountPct: o.mrp > o.price ? Math.round((1 - o.price / o.mrp) * 100) : null,
    goUrl: goUrl(o._id), isLowest: !!best && String(best._id) === String(o._id),
  }));
}

async function similar(p) {
  if (p.lowestPrice == null) {
    return toCards(await Product.find({ categoryId: p.categoryId, status: 'published', _id: { $ne: p._id } })
      .sort({ sanaviaScore: -1 }).limit(6).lean());
  }
  return toCards(await Product.find({
    categoryId: p.categoryId, status: 'published', _id: { $ne: p._id },
    lowestPrice: { $gte: p.lowestPrice * 0.7, $lte: p.lowestPrice * 1.3 },
  }).sort({ sanaviaScore: -1 }).limit(6).lean());
}

exports.product = async (req, res, next) => {
  try {
    const slug = String(req.params.slug).toLowerCase();
    const data = await cached(`product:${slug}`, 120, async () => {
      const p = await Product.findOne({ slug, status: 'published' }).lean();
      if (!p) return null;
      const category = await Category.findById(p.categoryId).lean();
      const [offers, sim] = await Promise.all([activeOffers(p._id), similar(p)]);
      const { __v, ...rest } = p;
      return { product: { ...rest, category: category ? { name: category.name, slug: category.slug, specFields: category.specFields, scoreConfig: category.scoreConfig, valueMetric: category.valueMetric } : null }, offers, similar: sim };
    });
    if (!data) return res.status(404).json({ message: 'Product not found' });
    res.json(data);
  } catch (err) { next(err); }
};

exports.priceHistory = async (req, res, next) => {
  try {
    const slug = String(req.params.slug).toLowerCase();
    const range = ['1m', '3m', '6m', 'all'].includes(req.query.range) ? req.query.range : undefined;
    const data = await cached(`product:${slug}:history:${range || 'default'}`, 300, async () => {
      const p = await Product.findOne({ slug, status: 'published' }).select('_id').lean();
      if (!p) return null;
      // v2 (FR-36, FR-37): per-store step series to today, ranges, badges. Rows of offers that are no
      // longer active are left out; old rows without storeId get it from their offer.
      const offers = await Offer.find({ productId: p._id, status: 'active' }).select('storeId price inStock').lean();
      const rows = await PriceHistory.find({ productId: p._id, offerId: { $in: offers.map((o) => o._id) } }).sort({ at: 1 }).lean();
      const stats = priceStats({ rows, offers, range });
      const stores = await Store.find({ _id: { $in: offers.map((o) => o.storeId) } }).select('name').lean();
      return { ...stats, stores: stores.map((st) => ({ id: st._id, name: st.name })) };
    });
    if (!data) return res.status(404).json({ message: 'Product not found' });
    res.json(data);
  } catch (err) { next(err); }
};

exports.compare = async (req, res, next) => {
  try {
    const refs = list(req.query.ids).slice(0, 4);
    if (!refs.length) return res.status(400).json({ message: 'ids is required', field: 'ids' });
    const data = await cached(`compare:${refs.join(',')}`, 120, async () => {
      const ids = refs.filter(isId);
      const slugs = refs.filter((r) => !isId(r)).map((s) => s.toLowerCase());
      const products = await Product.find({ status: 'published', $or: [{ _id: { $in: ids } }, { slug: { $in: slugs } }] }).lean();
      const cards = await toCards(products);
      const cats = await Category.find({ _id: { $in: products.map((p) => p.categoryId) } }).lean();
      const catMap = new Map(cats.map((c) => [String(c._id), c]));
      return {
        items: cards.map((c, i) => ({
          ...c, specs: products[i].specs || {}, scores: products[i].scores || {},
          pros: products[i].pros, cons: products[i].cons,
          specFields: catMap.get(String(products[i].categoryId))?.specFields || [],
        })),
      };
    });
    res.json(data);
  } catch (err) { next(err); }
};

// ---- Articles ----
exports.articles = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const filter = { status: 'published' };
    if (req.query.category) {
      const c = await Category.findOne({ slug: String(req.query.category).toLowerCase() }).select('_id').lean();
      filter.categoryId = c ? c._id : null;
    }
    const data = await cached(`listing:articles:${page}:${req.query.category || ''}`, 120, async () => {
      const [items, total] = await Promise.all([
        Article.find(filter).select('-body').sort({ publishedAt: -1 }).skip((page - 1) * 12).limit(12).lean(),
        Article.countDocuments(filter),
      ]);
      return { items, page, total, totalPages: Math.ceil(total / 12) };
    });
    res.json(data);
  } catch (err) { next(err); }
};

exports.article = async (req, res, next) => {
  try {
    const slug = String(req.params.slug).toLowerCase();
    const data = await cached(`listing:article:${slug}`, 120, async () => {
      const a = await Article.findOne({ slug, status: 'published' }).lean();
      if (!a) return null;
      const products = a.productIds?.length
        ? await toCards(await Product.find({ _id: { $in: a.productIds }, status: 'published' }).lean()) : [];
      return { article: a, products };
    });
    if (!data) return res.status(404).json({ message: 'Article not found' });
    res.json(data);
  } catch (err) { next(err); }
};

exports.sitemapData = async (req, res, next) => {
  try {
    const data = await cached('sitemap:data', 300, async () => {
      const pick = (m, f) => m.find(f).select('slug updatedAt').lean();
      const [products, categories, articles] = await Promise.all([
        // W8: indexable products only, visible Tier 1 categories only.
        pick(Product, { status: 'published', indexable: { $ne: false } }),
        pick(Category, { active: true, visible: { $ne: false }, tier: { $ne: 2 } }),
        pick(Article, { status: 'published' }),
      ]);
      return { products, categories, articles };
    });
    res.json(data);
  } catch (err) { next(err); }
};

// ---- v2 price badges on cards (FR-37) ----
// productId -> { lowest90d, belowAvg30dPct, belowAvg30dAmount } for products with a badge.
async function priceBadgesFor(products) {
  const out = new Map();
  const ids = products.filter((p) => p.lowestPrice != null).map((p) => p._id);
  if (!ids.length) return out;
  const offers = await Offer.find({ productId: { $in: ids }, status: 'active' }).select('productId storeId price inStock').lean();
  const rows = await PriceHistory.find({ offerId: { $in: offers.map((o) => o._id) } }).select('offerId price inStock at').sort({ at: 1 }).lean();
  const group = (list, key) => list.reduce((m, x) => m.set(String(x[key]), [...(m.get(String(x[key])) || []), x]), new Map());
  const offersBy = group(offers, 'productId');
  const rowsBy = group(rows, 'offerId');
  for (const id of ids) {
    const os = offersBy.get(String(id)) || [];
    const b = priceBadges({ rows: os.flatMap((o) => rowsBy.get(String(o._id)) || []), offers: os });
    if (b.lowest90d || b.belowAvg30dPct != null) out.set(String(id), b);
  }
  return out;
}

// ---- Category tree (v2, design W8 / §3) ----
// Hidden (visible:false) or inactive categories are never served. `visible` unset = not computed yet = shown.
const SHOWN = { active: true, visible: { $ne: false } };
const navType = (c) => ({ name: c.name, slug: c.slug, productCount: c.productCount || 0, minPrice: c.minPrice ?? null });
const byCountThenOrder = (a, b) => (b.productCount || 0) - (a.productCount || 0) || (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name);

// GET /categories/tree → visible groups (by order, then product count) with their visible types (largest first).
// `ungrouped` holds visible types without a group (databases not seeded with the tree yet).
exports.categoryTree = async (req, res, next) => {
  try {
    const data = await cached('listing:categories:tree', 300, async () => {
      const all = await Category.find(SHOWN).select('name slug kind tier parentId order productCount minPrice icon').lean();
      const groups = all.filter((c) => c.kind === 'group');
      const types = all.filter((c) => c.kind !== 'group');
      const groupIds = new Set(groups.map((g) => String(g._id)));
      const items = groups.map((g) => ({
        name: g.name, slug: g.slug, tier: g.tier || 1, icon: g.icon || null, order: g.order || 0,
        productCount: g.productCount || 0, minPrice: g.minPrice ?? null,
        types: types.filter((t) => String(t.parentId) === String(g._id)).sort(byCountThenOrder).map(navType),
      })).filter((g) => g.types.length)
        .sort((a, b) => a.order - b.order || b.productCount - a.productCount)
        .map(({ order, ...g }) => g);
      const ungrouped = types.filter((t) => !t.parentId || !groupIds.has(String(t.parentId))).sort(byCountThenOrder).map(navType);
      return { groups: items, ungrouped };
    });
    res.json(data);
  } catch (err) { next(err); }
};

// GET /categories/:slug → the category with kind, tier, parent and (groups) children, top products, guides, picks.
exports.categoryDetail = async (req, res, next) => {
  try {
    const slug = String(req.params.slug).toLowerCase();
    const data = await cached(`listing:category:${slug}`, 300, async () => {
      const c = await Category.findOne({ slug, ...SHOWN }).lean();
      if (!c) return null;
      const kind = c.kind === 'group' ? 'group' : 'type';
      const parent = c.parentId
        ? await Category.findOne({ _id: c.parentId, ...SHOWN }).select('name slug tier').lean() : null;
      // A type is Tier 2 when it or its group is (FR-46).
      const tier = Math.max(c.tier || 1, (parent && parent.tier) || 1);

      let children = [];
      let topProducts = [];
      let typeIds = [c._id];
      if (kind === 'group') {
        const kids = (await Category.find({ parentId: c._id, kind: { $ne: 'group' }, ...SHOWN })
          .select('name slug order productCount minPrice icon').lean()).sort(byCountThenOrder);
        typeIds = kids.map((k) => k._id);
        const picks = await Promise.all(kids.map((k) => Product.findOne({ categoryId: k._id, status: 'published' })
          .sort({ sanaviaScore: -1, _id: 1 }).lean()));
        const pickCards = await toCards(picks.filter(Boolean));
        const cardByCat = new Map(picks.filter(Boolean).map((p, i) => [String(p.categoryId), pickCards[i]]));
        children = kids.map((k) => ({ ...navType(k), icon: k.icon || null, topPick: cardByCat.get(String(k._id)) || null }));
        topProducts = await toCards(await Product.find({ categoryId: { $in: typeIds }, status: 'published' })
          .sort({ sanaviaScore: -1, _id: 1 }).limit(8).lean());
      }
      const guides = await Article.find({ status: 'published', categoryId: { $in: typeIds } })
        .select('title slug excerpt cover publishedAt updatedAt categoryId').sort({ publishedAt: -1 }).limit(6).lean();
      const { __v, ...rest } = c;
      return {
        category: { ...rest, kind, tier, parent: parent ? { name: parent.name, slug: parent.slug, tier: parent.tier || 1 } : null },
        children, topProducts, guides, picks: c.picks || [],
      };
    });
    if (!data) return res.status(404).json({ message: 'Category not found' });
    res.json(data);
  } catch (err) { next(err); }
};

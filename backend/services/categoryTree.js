// Category tree: computed visibility (FR-42) and the thin-page rule (FR-46). Design W8.
// Run nightly (cron/jobs/nightlyRecompute.js), after feed imports and after the price refresh.
const Category = require('../models/Category');
const Product = require('../models/Product');

const MIN_PRODUCTS = 5; // a type is visible with at least this many published products
const MIN_FILLED_SPECS = 3; // a product without a summary needs this many filled specs to be indexable

const isGroup = (c) => c.kind === 'group';
const same = (a, b) => (a ?? null) === (b ?? null);

// type:  productCount = published products, minPrice = lowest lowestPrice, visible = active && count ≥ 5.
// group: productCount = Σ visible types, minPrice = lowest of visible types, visible = active && ≥ 1 visible type.
async function recomputeVisibility() {
  const cats = await Category.find({}).select('kind active parentId visible productCount minPrice').lean();
  const stats = new Map((await Product.aggregate([
    { $match: { status: 'published' } },
    { $group: { _id: '$categoryId', n: { $sum: 1 }, min: { $min: '$lowestPrice' } } },
  ])).map((s) => [String(s._id), s]));

  const next = new Map();
  for (const c of cats.filter((x) => !isGroup(x))) {
    const s = stats.get(String(c._id));
    const productCount = s ? s.n : 0;
    next.set(String(c._id), {
      productCount, minPrice: s && s.min != null ? s.min : null,
      visible: c.active !== false && productCount >= MIN_PRODUCTS,
    });
  }
  for (const g of cats.filter(isGroup)) {
    const kids = cats.filter((c) => !isGroup(c) && String(c.parentId) === String(g._id)).map((c) => next.get(String(c._id)));
    const shown = kids.filter((k) => k.visible);
    const prices = shown.map((k) => k.minPrice).filter((p) => p != null);
    next.set(String(g._id), {
      productCount: shown.reduce((a, k) => a + k.productCount, 0),
      minPrice: prices.length ? Math.min(...prices) : null,
      visible: g.active !== false && shown.length > 0,
    });
  }

  const ops = [];
  for (const c of cats) {
    const n = next.get(String(c._id));
    if (c.visible === n.visible && same(c.productCount, n.productCount) && same(c.minPrice, n.minPrice)) continue;
    ops.push({ updateOne: { filter: { _id: c._id }, update: { $set: n } } });
  }
  if (ops.length) await Category.bulkWrite(ops);
  const values = cats.map((c) => ({ group: isGroup(c), ...next.get(String(c._id)) }));
  return {
    types: values.filter((v) => !v.group).length,
    visibleTypes: values.filter((v) => !v.group && v.visible).length,
    groups: values.filter((v) => v.group).length,
    visibleGroups: values.filter((v) => v.group && v.visible).length,
    changed: ops.length,
  };
}

function filledSpecCount(specs) {
  const entries = specs instanceof Map ? [...specs.values()] : Object.values(specs || {});
  return entries.filter((v) => v !== null && v !== undefined && String(v).trim() !== '').length;
}

// FR-46: published, has a summary or ≥ 3 filled specs, and sits in a Tier 1 category.
function isIndexable(product, tier = 1) {
  if (product.status !== 'published') return false;
  if (tier !== 1) return false;
  const hasSummary = typeof product.summary === 'string' && product.summary.trim() !== '';
  return hasSummary || filledSpecCount(product.specs) >= MIN_FILLED_SPECS;
}

// Writes Product.indexable for every product whose value changed.
// (Kept here rather than in services/pricing.js#recomputeProduct, which belongs to the price workstream.)
async function recomputeIndexable() {
  const cats = await Category.find({}).select('tier parentId').lean();
  const byId = new Map(cats.map((c) => [String(c._id), c]));
  // A type counts as Tier 2 when it or its group is Tier 2.
  const tierOf = (id) => {
    const c = byId.get(String(id));
    if (!c) return 1;
    const parent = c.parentId && byId.get(String(c.parentId));
    return Math.max(c.tier || 1, (parent && parent.tier) || 1);
  };
  const products = await Product.find({}).select('status summary specs categoryId indexable').lean();
  const ops = [];
  let indexable = 0;
  for (const p of products) {
    const value = isIndexable(p, tierOf(p.categoryId));
    if (value) indexable++;
    if (p.indexable === value) continue;
    ops.push({ updateOne: { filter: { _id: p._id }, update: { $set: { indexable: value } } } });
  }
  if (ops.length) await Product.bulkWrite(ops);
  return { products: products.length, indexable, changed: ops.length };
}

module.exports = { recomputeVisibility, recomputeIndexable, isIndexable, filledSpecCount, MIN_PRODUCTS, MIN_FILLED_SPECS };

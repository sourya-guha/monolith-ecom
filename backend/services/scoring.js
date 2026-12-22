// Sanavia Score (design "Scoring", W6). Sub-scores are 0-100 ints stored in Product.scores.
const Category = require('../models/Category');
const Product = require('../models/Product');

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

// Percentile rank (0-100) of `value` within `values`; ties share the average rank.
// Lowest = 0, highest = 100, a single value = 50.
function percentile(values, value) {
  const n = values.length;
  if (!n) return null;
  if (n === 1) return 50;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < value) below++;
    else if (v === value) equal++;
  }
  if (!equal) return null;
  return ((below + (equal - 1) / 2) / (n - 1)) * 100;
}

const toNum = (v) => {
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = typeof v === 'number' ? v : (v != null && v !== '' ? Number(v) : NaN);
  return Number.isFinite(n) ? n : null;
};

const getSpec = (p, key) => (p.specs instanceof Map ? p.specs.get(key) : p.specs?.[key]);

// Which specField a computed scoreConfig entry scores: explicit specKey, an exact key match,
// or the single number/bool field whose key starts with the score key (protein -> proteinPerServingG).
function resolveSpecField(category, sc) {
  const fields = (category.specFields || []).filter((f) => f.type === 'number' || f.type === 'bool');
  if (sc.specKey) return fields.find((f) => f.key === sc.specKey) || null;
  const exact = fields.find((f) => f.key === sc.key);
  if (exact) return exact;
  const prefixed = fields.filter((f) => f.key.toLowerCase().startsWith(sc.key.toLowerCase()));
  return prefixed.length === 1 ? prefixed[0] : null;
}

// Raw metric used for a computed sub-score; higher = better after inversion.
function metricFor(category, sc) {
  if (sc.key === 'value') {
    // 100 - percentile(valueMetric); categories without a valueMetric fall back to lowestPrice.
    const useMetric = !!category.valueMetric?.key;
    return { get: (p) => toNum(useMetric ? p.valueMetric : p.lowestPrice), better: 'low' };
  }
  const field = resolveSpecField(category, sc);
  if (field) return { get: (p) => toNum(getSpec(p, field.key)), better: field.compareBetter || 'high' };
  if (sc.key === 'features') {
    // No matching field: count of "yes" bool features.
    const bools = (category.specFields || []).filter((f) => f.type === 'bool');
    if (!bools.length) return null;
    return {
      get: (p) => (bools.some((f) => getSpec(p, f.key) != null)
        ? bools.filter((f) => toNum(getSpec(p, f.key)) === 1).length : null),
      better: 'high',
    };
  }
  return null;
}

// Computed sub-scores for every product: { [productId]: { [scoreKey]: 0-100 | null } }.
function computeSubScores(category, products) {
  const out = Object.fromEntries(products.map((p) => [String(p._id), {}]));
  for (const sc of category.scoreConfig || []) {
    if (sc.source !== 'computed') continue;
    const m = metricFor(category, sc);
    const vals = products.map((p) => (m ? m.get(p) : null));
    const pop = vals.filter((v) => v != null);
    products.forEach((p, i) => {
      const v = vals[i];
      let score = null;
      if (v != null) {
        const pct = percentile(pop, v);
        score = clamp(m.better === 'low' ? 100 - pct : pct);
      }
      out[String(p._id)][sc.key] = score;
    });
  }
  return out;
}

// Σ weight·score / Σ weight over available sub-scores; null when none are available.
function sanaviaScore(scoreConfig, scores) {
  let num = 0;
  let den = 0;
  for (const sc of scoreConfig || []) {
    const s = scores instanceof Map ? scores.get(sc.key) : scores?.[sc.key];
    const w = sc.weight ?? 1;
    if (typeof s !== 'number' || !Number.isFinite(s) || !(w > 0)) continue;
    num += w * s;
    den += w;
  }
  return den ? clamp(num / den) : null;
}

// Updates computed sub-scores + sanaviaScore for all published products of a category.
async function recomputeCategoryScores(categoryId) {
  const category = await Category.findById(categoryId).lean();
  if (!category) return 0;
  const products = await Product.find({ categoryId, status: 'published' });
  const computed = computeSubScores(category, products);
  for (const p of products) {
    const scores = new Map(p.scores || []);
    for (const [k, v] of Object.entries(computed[String(p._id)])) {
      if (v == null) scores.delete(k);
      else scores.set(k, v);
    }
    p.scores = scores;
    p.sanaviaScore = sanaviaScore(category.scoreConfig, scores);
    await p.save();
  }
  return products.length;
}

module.exports = { percentile, resolveSpecField, computeSubScores, sanaviaScore, recomputeCategoryScores };

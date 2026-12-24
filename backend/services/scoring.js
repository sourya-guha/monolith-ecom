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

// ---------------------------------------------------------------------------------------------
// v2 scoring sheets (FR-52 to FR-54, design W10). A category uses them when any scoreConfig entry
// has a `method`. Categories without methods keep the v1 behaviour above.

const MIN_COVERAGE = 0.7;
const usesMethods = (category) => (category.scoreConfig || []).some((sc) => sc.method);

// Which categories may show a Sanavia Score (FR-52):
//   'approved' sheet → yes; 'draft' sheet → no;
//   no sheet yet (no `scoring`, or status 'none') with v1 config → keeps its v1 score (decision, see progress/c.md).
function scoringAllowed(category) {
  const status = category.scoring?.status;
  if (status === 'approved') return true;
  if (status === 'draft') return false;
  return !usesMethods(category);
}

// The method of an entry; entries without one map to the v1 meaning of `source`.
function methodOf(sc) {
  if (sc.method) return sc.method;
  if (sc.source !== 'computed') return 'manual';
  return sc.key === 'value' ? 'value' : 'percentile';
}

const hasListing = (p, registries) => (p.verifications || [])
  .some((v) => registries.includes(v.registry) && (v.status === 'listed' || v.status === 'passed'));

// Raw input of a factor for one product, or null when there's no data.
function factValue(category, sc, p) {
  const method = methodOf(sc);
  const params = sc.params || {};
  let raw = null;
  if (method === 'manual') {
    const s = p.scores instanceof Map ? p.scores.get(sc.key) : p.scores?.[sc.key];
    raw = typeof s === 'number' && Number.isFinite(s) ? s : null;
  } else if (method === 'value') {
    raw = sc.specKey ? toNum(getSpec(p, sc.specKey)) : toNum(p.valueMetric);
  } else if (method === 'bool' && Array.isArray(params.verifiedBy)) {
    raw = hasListing(p, params.verifiedBy) ? true : (sc.specKey ? getSpec(p, sc.specKey) ?? null : null);
  } else if (method === 'lookup') {
    raw = getSpec(p, sc.specKey || sc.key) ?? null;
  } else if (method === 'bool') {
    raw = getSpec(p, sc.specKey || sc.key) ?? null;
  } else {
    const field = sc.specKey ? { key: sc.specKey } : resolveSpecField(category, sc);
    raw = field ? toNum(getSpec(p, field.key)) : null;
  }
  if (raw == null && params.missingAs !== undefined) raw = params.missingAs;
  return raw;
}

// target: 100 inside [lo, hi]; linear from 50 at 0 up to 100 at lo; linear from 100 at hi down to 50
// at the safe upper limit; 20 above it.
function targetScore(x, { lo, hi, upper } = {}) {
  if (![lo, hi].every(Number.isFinite) || x < 0) return null;
  if (x >= lo && x <= hi) return 100;
  if (x < lo) return lo > 0 ? 50 + 50 * (x / lo) : 100;
  if (Number.isFinite(upper) && x > upper) return 20;
  if (Number.isFinite(upper) && upper > hi) return 100 - 50 * ((x - hi) / (upper - hi));
  return 100;
}

const toBool = (v) => (typeof v === 'string' ? ['yes', 'true', '1'].includes(v.toLowerCase()) : !!v);

// Factor score 0-100 (or null) for a raw value. `peerValues` are the raws of the whole type.
function methodScore(method, raw, peerValues, params = {}) {
  switch (method) {
    case 'percentile': {
      const pct = percentile(peerValues, toNum(raw));
      if (pct == null) return null;
      return params.better === 'low' ? 100 - pct : pct;
    }
    case 'value': {
      const pct = percentile(peerValues, toNum(raw));
      return pct == null ? null : 100 - pct;
    }
    case 'lookup': {
      const v = params.table?.[String(raw)];
      return typeof v === 'number' ? v : (typeof params.default === 'number' ? params.default : null);
    }
    case 'bool': return toBool(raw) ? 100 : 0;
    case 'target': return targetScore(toNum(raw), params);
    case 'manual': return toNum(raw);
    default: return null;
  }
}

// Scores one product against its peers (all published products of the type, itself included).
// Returns { scores, coverage, sanaviaScore, missing }; sanaviaScore is null below 70% coverage.
function scoreProduct(category, product, peers) {
  const scores = {};
  const missing = [];
  let total = 0;
  let used = 0;
  let weighted = 0;
  for (const sc of category.scoreConfig || []) {
    const w = sc.weight ?? 1;
    if (!(w > 0)) continue;
    total += w;
    const method = methodOf(sc);
    const raw = factValue(category, sc, product);
    let s = null;
    if (raw != null) {
      const field = !sc.specKey && method === 'percentile' ? resolveSpecField(category, sc) : null;
      const params = { better: field?.compareBetter, ...(sc.params || {}) };
      const peerValues = ['percentile', 'value'].includes(method)
        ? peers.map((p) => toNum(factValue(category, sc, p))).filter((v) => v != null) : [];
      s = methodScore(method, raw, peerValues, params);
    }
    if (s == null) { missing.push(sc.key); continue; }
    s = clamp(s);
    scores[sc.key] = s;
    weighted += s * w;
    used += w;
  }
  const coverage = total ? used / total : 0;
  const ok = used > 0 && coverage + 1e-9 >= MIN_COVERAGE;
  return { scores, coverage, sanaviaScore: ok ? clamp(weighted / used) : null, missing };
}

// v2 recompute for one category's products (documents). Manual sub-scores are kept as typed.
async function recomputeWithMethods(category, products) {
  const allowed = scoringAllowed(category);
  for (const p of products) {
    const r = scoreProduct(category, p, products);
    const scores = new Map(p.scores || []);
    for (const sc of category.scoreConfig || []) {
      if (methodOf(sc) === 'manual') continue;
      if (r.scores[sc.key] == null) scores.delete(sc.key);
      else scores.set(sc.key, r.scores[sc.key]);
    }
    p.scores = scores;
    p.scoreCoverage = Math.round(r.coverage * 100) / 100;
    p.sanaviaScore = allowed ? r.sanaviaScore : null;
    await p.save();
  }
  return products.length;
}

// Updates computed sub-scores + sanaviaScore for all published products of a category.
async function recomputeCategoryScores(categoryId) {
  const category = await Category.findById(categoryId).lean();
  if (!category) return 0;
  const products = await Product.find({ categoryId, status: 'published' });
  if (usesMethods(category) || ['draft', 'approved'].includes(category.scoring?.status)) {
    return recomputeWithMethods(category, products);
  }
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

module.exports = {
  percentile, resolveSpecField, computeSubScores, sanaviaScore, recomputeCategoryScores,
  scoreProduct, methodScore, targetScore, scoringAllowed, MIN_COVERAGE,
};

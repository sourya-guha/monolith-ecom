// Label-fact extraction (FR-50, FR-51, design W9).
//
// extractFacts(typeSlug, html) reads a store's product HTML in memory and returns label facts
// [{ key, value, confidence: 'high'|'low', snippet }]. The HTML itself is never stored: callers
// keep only the facts and hashText(html), so extraction reruns only when the label text changes.
const crypto = require('crypto');
const FactReview = require('../../../models/FactReview');
const protein = require('./protein-powder');

// Category slug → parser. The live protein category's slug is 'protein'.
const PARSERS = { protein, 'protein-powder': protein };

const hashText = (text) => crypto.createHash('sha1').update(String(text || '')).digest('hex');
const parserFor = (typeSlug) => PARSERS[typeSlug] || null;

function extractFacts(typeSlug, html) {
  const p = parserFor(typeSlug);
  return p ? p.parse(html) : [];
}

const getMap = (m, k) => (m instanceof Map ? m.get(k) : m?.[k]);

// Decides what to do with each fact, without writing anything:
//   admin-entered (or E4-verified) key → skip (never overwritten by the label);
//   low confidence → review; a different value already saved from the label → review (conflict);
//   otherwise → set the spec with factSources[key] = { level: 'L', url }.
function planFactWrites(product, facts) {
  const plan = { set: [], review: [], skipped: [] };
  for (const f of facts) {
    const src = getMap(product.factSources, f.key);
    const current = getMap(product.specs, f.key);
    if (src?.level === 'admin' || src?.level === 'E4') { plan.skipped.push({ ...f, why: src.level }); continue; }
    if (f.confidence !== 'high') { plan.review.push({ ...f, reason: 'low-confidence' }); continue; }
    // A different value is already saved (from an older label, or typed in before factSources existed).
    if (current != null && current !== f.value) { plan.review.push({ ...f, reason: 'conflict' }); continue; }
    plan.set.push(f);
  }
  return plan;
}

// Applies a plan to a Product document and saves it. Open reviews are not duplicated.
async function applyFacts(product, facts, { url, sourceHash } = {}) {
  const plan = planFactWrites(product, facts);
  const at = new Date();
  for (const f of plan.set) {
    product.specs.set(f.key, f.value);
    product.factSources.set(f.key, { level: 'L', url, at });
  }
  for (const r of plan.review) {
    const exists = await FactReview.exists({ productId: product._id, key: r.key, value: r.value, status: 'open' });
    if (!exists) {
      await FactReview.create({
        productId: product._id, key: r.key, value: r.value, snippet: r.snippet, url, reason: r.reason,
      });
    }
  }
  if (sourceHash) product.sourceHash = sourceHash;
  await product.save();
  return plan;
}

// Hit rate per key over a list of fact lists: { key: { high, low, total, rate } }.
function hitRate(results, keys) {
  const out = {};
  for (const k of keys) {
    let high = 0;
    let low = 0;
    for (const facts of results) {
      const f = facts.find((x) => x.key === k);
      if (f?.confidence === 'high') high++;
      else if (f) low++;
    }
    out[k] = { high, low, total: results.length, rate: results.length ? (high + low) / results.length : 0 };
  }
  return out;
}

// Import / refresh hook (T10.1): re-extracts label facts when the store text changed.
// `html` is used in memory only and never written. Returns null when nothing ran.
// `slugFor(categoryId)` maps a product's category to its slug (the caller caches it).
async function syncLabelFacts(productId, html, { url, slugFor } = {}) {
  if (!html) return null;
  const Product = require('../../../models/Product');
  const product = await Product.findById(productId);
  if (!product) return null;
  const slug = await slugFor(product.categoryId);
  if (!parserFor(slug)) return null;
  const sourceHash = hashText(html);
  if (product.sourceHash === sourceHash) return null;
  return applyFacts(product, extractFacts(slug, html), { url, sourceHash });
}

// Cached categoryId -> slug lookup for syncLabelFacts.
function categorySlugLookup() {
  const Category = require('../../../models/Category');
  const cache = new Map();
  return async (id) => {
    const k = String(id);
    if (!cache.has(k)) cache.set(k, (await Category.findById(id).select('slug').lean())?.slug || null);
    return cache.get(k);
  };
}

module.exports = { extractFacts, hashText, parserFor, planFactWrites, applyFacts, hitRate, syncLabelFacts, categorySlugLookup, PARSERS };

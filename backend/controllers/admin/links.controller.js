// W2 steps 1-4: link preview (no writes).
const Store = require('../../models/Store');
const Product = require('../../models/Product');
const cuelinks = require('../../services/cuelinks');
const { normaliseStoreUrl, domainCandidates } = require('../../services/url');

const STOP = new Set(['p', 'dp', 'product', 'products', 'item', 'buy', 'html', 'htm', 'shop', 'the', 'and', 'for', 'with']);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function urlWords(url) {
  const u = new URL(url);
  const words = decodeURIComponent(u.pathname).toLowerCase().split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w));
  return [...new Set(words)];
}

async function matchProducts(url) {
  const words = urlWords(url);
  if (!words.length) return [];
  const re = new RegExp(words.map(esc).join('|'), 'i');
  const found = await Product.find({ $or: [{ title: re }, { brand: re }] }).select('title slug brand images status').limit(100).lean();
  return found
    .map((p) => {
      const t = new Set(`${p.brand || ''} ${p.title}`.toLowerCase().split(/[^a-z0-9]+/));
      return { p, overlap: words.filter((w) => t.has(w)).length };
    })
    .filter((x) => x.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap || a.p.title.length - b.p.title.length)
    .slice(0, 5)
    .map(({ p, overlap }) => ({ id: p._id, title: p.title, slug: p.slug, brand: p.brand, image: (p.images || [])[0] || null, status: p.status, overlap }));
}

const storeInfo = (s) => ({
  id: s._id, name: s.name, slug: s.slug, logo: s.logo, linkable: s.linkable, accessStatus: s.cuelinks?.accessStatus || 'unknown',
});

exports.preview = async (req, res, next) => {
  try {
    const { url } = req.body || {};
    if (typeof url !== 'string' || !url.trim()) return res.status(400).json({ message: 'url is required', field: 'url' });
    let normalisedUrl;
    try {
      normalisedUrl = normaliseStoreUrl(url);
      if (!/^https?:$/.test(new URL(normalisedUrl).protocol)) throw new Error('protocol');
    } catch {
      return res.status(400).json({ message: 'url is not a valid http(s) URL', field: 'url' });
    }

    const candidates = domainCandidates(normalisedUrl);
    let store = null;
    for (const domain of candidates) {
      store = await Store.findOne({ domain });
      if (store) break;
    }

    let trackingUrl = null;
    let affiliated = false;
    let error;
    if (store) {
      try {
        const r = await cuelinks.convertLink(normalisedUrl);
        trackingUrl = r.trackingUrl;
        affiliated = !!r.affiliated;
      } catch (e) {
        error = e.message;
      }
    }

    const matchedProducts = await matchProducts(normalisedUrl);
    res.json({
      normalisedUrl, store: store ? storeInfo(store) : null, trackingUrl, affiliated, matchedProducts,
      ...(error ? { error } : {}),
    });
  } catch (err) { next(err); }
};

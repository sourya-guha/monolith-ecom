// W1: GET /go/:offerId -> 302 to the Cuelinks tracking URL with subid = Click._id.
const crypto = require('crypto');
const mongoose = require('mongoose');
const Offer = require('../models/Offer');
const Click = require('../models/Click');
const { getCache, setCache } = require('../utils/cache');
const { isBot } = require('../services/botFilter');

const CACHE_TTL = 10 * 60;
const OBJECT_ID = /^[a-f0-9]{24}$/i;
const LINKABLE = ['open', 'approved'];
const FALLBACK_SALT = 'sanavia-ip-salt-unset';
let saltWarned = false;

const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

function ipHash(ip) {
  let salt = process.env.IP_HASH_SALT;
  if (!salt) {
    if (!saltWarned) { console.warn('[go] IP_HASH_SALT is not set; using a constant fallback salt'); saltWarned = true; }
    salt = FALLBACK_SALT;
  }
  return crypto.createHash('sha256').update(`${ip || ''}${salt}`).digest('hex');
}

// Offer + store linkability + product slug, cached in Redis for 10 min.
async function loadOffer(id) {
  const key = `offer:${id}`;
  const cached = await getCache(key);
  if (cached) return cached;
  const o = await Offer.findById(id)
    .populate('storeId', 'active cuelinks.accessStatus')
    .populate('productId', 'slug')
    .lean();
  if (!o) return null;
  const s = o.storeId;
  const data = {
    _id: String(o._id),
    productId: String(o.productId?._id || o.productId),
    productSlug: o.productId?.slug || null,
    storeId: String(s?._id || o.storeId),
    storeUrl: o.storeUrl,
    affiliateUrl: o.affiliateUrl || null,
    status: o.status,
    linkable: !!(s && s.active && LINKABLE.includes(s.cuelinks?.accessStatus)),
  };
  await setCache(key, data, CACHE_TTL);
  return data;
}

function withSubId(url, subId) {
  try {
    const u = new URL(url);
    u.searchParams.set('subid', subId);
    return u.toString();
  } catch {
    return url;
  }
}

function refPath(req) {
  const ref = req.get('referer');
  if (!ref) return undefined;
  try { return new URL(ref).pathname.slice(0, 300); } catch { return undefined; }
}

exports.go = async (req, res, next) => {
  try {
    const { offerId } = req.params;
    if (!OBJECT_ID.test(offerId)) return res.status(404).json({ message: 'Offer not found' });
    const offer = await loadOffer(offerId);
    if (!offer) return res.status(404).json({ message: 'Offer not found' });

    res.set('Cache-Control', 'no-store');
    if (offer.status !== 'active' || !offer.linkable) {
      const dest = offer.productSlug
        ? `${frontendUrl()}/p/${encodeURIComponent(offer.productSlug)}?unavailable=1`
        : `${frontendUrl()}/`;
      return res.redirect(302, dest);
    }

    if (!offer.affiliateUrl) console.warn(`[go] offer ${offer._id} has no affiliateUrl; sending untracked storeUrl`);
    const ua = req.get('user-agent') || '';
    let target = offer.affiliateUrl || offer.storeUrl;

    if (!isBot(ua)) {
      const clickId = new mongoose.Types.ObjectId();
      if (offer.affiliateUrl) target = withSubId(offer.affiliateUrl, String(clickId));
      Click.create({
        _id: clickId, offerId: offer._id, productId: offer.productId, storeId: offer.storeId,
        page: refPath(req), ipHash: ipHash(req.ip), ua: ua.slice(0, 500),
      }).catch((e) => console.error('[go] click insert failed:', e.message)); // fire-and-forget
    }
    return res.redirect(302, target);
  } catch (err) {
    return next(err);
  }
};

exports._internal = { withSubId, ipHash, loadOffer };

// Price graph data and honest price badges (FR-36, FR-37), from PriceHistory rows (changes only).
// Each offer's price holds until its next row; the latest state is extended to "now".
const DAY = 24 * 3600 * 1000;
const RANGES = { '1m': 30, '3m': 90, '6m': 180 };
const CHART_MIN_DAYS = 7;
const LOWEST_WINDOW_DAYS = 90;
const AVG_WINDOW_DAYS = 30;
const BELOW_AVG_MIN_PCT = 5;

const ms = (d) => +new Date(d);
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * offerId -> [{t, price, inStock}] ascending, for the given (currently active) offers only.
 * The offer's current state is appended at `now`, so every line runs to today.
 */
function buildSeries(rows, offers, now) {
  const byOffer = new Map(offers.map((o) => [String(o._id), []]));
  for (const r of rows) {
    const s = byOffer.get(String(r.offerId));
    if (s) s.push({ t: ms(r.at), price: r.price, inStock: r.inStock !== false });
  }
  for (const o of offers) {
    const s = byOffer.get(String(o._id));
    s.sort((a, b) => a.t - b.t);
    s.push({ t: ms(now), price: o.price, inStock: o.inStock !== false, now: true });
  }
  return byOffer;
}

// The value of a step series at time t (last point at or before t), or null before it starts.
function valueAt(series, t) {
  let v = null;
  for (const p of series) { if (p.t <= t) v = p; else break; }
  return v;
}

// Lowest in-stock price across offers at time t (null when nothing is in stock).
function lowestAt(seriesMap, t) {
  let lo = null;
  for (const s of seriesMap.values()) {
    const v = valueAt(s, t);
    if (v && v.inStock && (lo == null || v.price < lo)) lo = v.price;
  }
  return lo;
}

// Lowest-line samples: one per day going back from now, plus every change point, within [from, now].
function samples(seriesMap, from, now) {
  const times = new Set();
  for (let t = ms(now); t >= from; t -= DAY) times.add(t);
  for (const s of seriesMap.values()) for (const p of s) if (p.t >= from && p.t <= ms(now)) times.add(p.t);
  return [...times].sort((a, b) => a - b).map((t) => ({ t, v: lowestAt(seriesMap, t) })).filter((x) => x.v != null);
}

// Daily samples only (for time-fair averages): k = 0..days-1 days before now.
function dailyValues(seriesMap, days, now, since) {
  const out = [];
  for (let k = 0; k < days; k++) {
    const t = ms(now) - k * DAY;
    if (t < since) break;
    const v = lowestAt(seriesMap, t);
    if (v != null) out.push(v);
  }
  return out;
}

function availableRanges(daysTracked) {
  const r = ['1m'];
  if (daysTracked > RANGES['1m']) r.push('3m');
  if (daysTracked > RANGES['3m']) r.push('6m');
  r.push('all');
  return r;
}

// FR-37. Never compares against MRP.
function badges(seriesMap, { current, since, now, daysTracked }) {
  const out = { lowest90d: false, belowAvg30dPct: null, belowAvg30dAmount: null };
  if (current == null) return out;
  if (daysTracked >= LOWEST_WINDOW_DAYS) {
    const window = samples(seriesMap, ms(now) - LOWEST_WINDOW_DAYS * DAY, now);
    out.lowest90d = window.length > 0 && current <= Math.min(...window.map((x) => x.v));
  }
  if (daysTracked >= AVG_WINDOW_DAYS) {
    const vals = dailyValues(seriesMap, AVG_WINDOW_DAYS, now, since);
    if (vals.length) {
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const pct = ((avg - current) / avg) * 100;
      if (pct >= BELOW_AVG_MIN_PCT) {
        out.belowAvg30dPct = round1(pct);
        out.belowAvg30dAmount = Math.round(avg - current);
      }
    }
  }
  return out;
}

/**
 * @param {{rows: object[], offers: {_id, storeId, price, inStock}[], now?: Date, range?: string}} input
 *   rows: PriceHistory rows of the product; offers: its currently active offers.
 */
function priceStats({ rows, offers, now = new Date(), range }) {
  const seriesMap = buildSeries(rows, offers, now);
  const storeOf = new Map(offers.map((o) => [String(o._id), o.storeId ? String(o.storeId) : null]));
  let since = null;
  for (const s of seriesMap.values()) if (s.length && (since == null || s[0].t < since)) since = s[0].t;
  const daysTracked = since == null ? 0 : (ms(now) - since) / DAY;
  const ranges = availableRanges(daysTracked);
  const chosen = ranges.includes(range) ? range : (ranges.includes('6m') ? '6m' : 'all');
  const from = chosen === 'all' || since == null ? since : Math.max(since, ms(now) - RANGES[chosen] * DAY);
  const current = lowestAt(seriesMap, ms(now));

  // Points in the range per offer, with a carry-in point at the range start so steps start right.
  const points = [];
  for (const [offerId, s] of seriesMap) {
    const storeId = storeOf.get(offerId);
    const carry = valueAt(s, from);
    if (carry && carry.t < from) points.push({ offerId, storeId, price: carry.price, inStock: carry.inStock, at: new Date(from) });
    for (const p of s) {
      if (p.t >= from) points.push({ offerId, storeId, price: p.price, inStock: p.inStock, at: new Date(p.t), ...(p.now ? { now: true } : {}) });
    }
  }
  points.sort((a, b) => ms(a.at) - ms(b.at));

  const inRange = since == null ? [] : samples(seriesMap, from, now).map((x) => x.v);
  const daily = since == null ? [] : dailyValues(seriesMap, Math.ceil((ms(now) - from) / DAY) + 1, now, from);
  return {
    range: chosen,
    ranges,
    since: since == null ? null : new Date(since),
    daysTracked: Math.floor(daysTracked),
    showChart: daysTracked >= CHART_MIN_DAYS,
    points,
    min: inRange.length ? Math.min(...inRange) : null,
    avg: daily.length ? Math.round(daily.reduce((a, b) => a + b, 0) / daily.length) : null,
    current,
    ...badges(seriesMap, { current, since, now, daysTracked }),
  };
}

// Badges only, for product cards.
function priceBadges({ rows, offers, now = new Date() }) {
  const s = priceStats({ rows, offers, now, range: 'all' });
  return { lowest90d: s.lowest90d, belowAvg30dPct: s.belowAvg30dPct, belowAvg30dAmount: s.belowAvg30dAmount };
}

module.exports = { priceStats, priceBadges, availableRanges, DAY };

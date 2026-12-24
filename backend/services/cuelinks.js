// Thin Cuelinks V3 wrapper. Backend only. Never logs or includes the API key in errors.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });

const BASE = 'https://developers.cuelinks.com/pub_api/v3';
const INDIA = 252;
const TIMEOUT_MS = 8000;
const TRIES = 3;

const opts = { backoffMs: 500 }; // tests may shrink this
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CuelinksError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'CuelinksError';
    this.status = status;
  }
}

async function request(method, path, { query, body } = {}) {
  const key = process.env.CUELINKS_API_KEY;
  if (!key) throw new CuelinksError('CUELINKS_API_KEY is not set');
  const qs = query ? `?${new URLSearchParams(query)}` : '';
  const url = `${BASE}${path}${qs}`;
  let lastErr;

  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Token ${key}`,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      if (res.ok) return await res.json();
      const text = (await res.text().catch(() => '')).slice(0, 300);
      lastErr = new CuelinksError(`Cuelinks ${method} ${path} failed: ${res.status} ${text}`, res.status);
      if (res.status !== 429 && res.status < 500) throw lastErr; // 4xx: no retry
    } catch (e) {
      if (e instanceof CuelinksError && e.status && e.status !== 429 && e.status < 500) throw e;
      if (!(e instanceof CuelinksError)) {
        const reason = e.name === 'AbortError' ? 'timeout' : (e.cause?.code || e.message || 'network error');
        lastErr = new CuelinksError(`Cuelinks ${method} ${path} failed: ${reason}`);
      }
    } finally {
      clearTimeout(timer);
    }
    if (attempt < TRIES) await sleep(opts.backoffMs * 2 ** (attempt - 1));
  }
  throw lastErr;
}

const ping = () => request('GET', '/ping');

// One page (30 items max, whatever per_page says). Returns { data, meta }.
const listCampaigns = ({ page = 1 } = {}) =>
  request('GET', '/campaigns', { query: { country_id: INDIA, page } });

// Cuelinks channel (website) the tracking link is credited to. Without it, Cuelinks uses the
// account's default channel. Set CUELINKS_CHANNEL_ID to the Sanavia channel.
const channelId = () => {
  const id = String(process.env.CUELINKS_CHANNEL_ID || '').trim();
  return /^\d+$/.test(id) ? Number(id) : null;
};

async function convertLink(url, { subid } = {}) {
  const channel = channelId();
  const body = { url, ...(subid ? { subid } : {}), ...(channel ? { channel_id: channel } : {}) };
  const json = await request('POST', '/links/convert', { body });
  const d = json.data || json;
  return {
    trackingUrl: d.tracking_url ?? null,
    shortUrl: d.short_url ?? null,
    affiliated: d.affiliated !== false && !!d.tracking_url,
    campaign: d.campaign ?? null,
  };
}

const listTransactions = ({ updatedSince, page = 1 } = {}) =>
  request('GET', '/transactions', { query: { page, ...(updatedSince ? { updated_since: updatedSince } : {}) } });

const requestAccess = (campaignId) =>
  request('POST', `/campaigns/${encodeURIComponent(campaignId)}/request_access`, { body: {} });

module.exports = { ping, listCampaigns, convertLink, listTransactions, requestAccess, channelId, CuelinksError, _opts: opts };

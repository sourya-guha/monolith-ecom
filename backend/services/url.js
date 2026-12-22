// URL helpers for store links.
const TRACKING = /^(utm_.*|fbclid|gclid|msclkid|igshid)$/i;
// Common two-level public suffixes in India so "x.co.in" keeps three labels.
const TWO_LEVEL = new Set(['co.in', 'org.in', 'net.in', 'gov.in', 'ac.in', 'firm.in', 'ind.in']);

function normaliseStoreUrl(input) {
  const u = new URL(String(input).trim());
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  return u.toString();
}

function stripPrefix(host) {
  return String(host).toLowerCase().replace(/\.$/, '').replace(/^(www|m)\./, '');
}

// Accepts a hostname or full URL; returns the domain without www./m.
function hostToDomain(hostOrUrl) {
  let host = String(hostOrUrl).trim();
  if (/^[a-z]+:\/\//i.test(host)) host = new URL(host).hostname;
  return stripPrefix(host);
}

// Parent domain: shop.x.com -> x.com ; shop.x.co.in -> x.co.in. null if already registrable.
function parentDomain(domain) {
  const parts = domain.split('.');
  const keep = TWO_LEVEL.has(parts.slice(-2).join('.')) ? 3 : 2;
  return parts.length > keep ? parts.slice(-keep).join('.') : null;
}

// Domains to try when looking up a Store, most specific first.
function domainCandidates(hostOrUrl) {
  const d = hostToDomain(hostOrUrl);
  const p = parentDomain(d);
  return p ? [d, p] : [d];
}

module.exports = { normaliseStoreUrl, hostToDomain, parentDomain, domainCandidates };

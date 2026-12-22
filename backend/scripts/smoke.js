// Smoke test: node scripts/smoke.js http://localhost:5000
// Exits non-zero if any check fails. Read-only except that /go logs one Click.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function runSmoke(baseUrl, log = console.log) {
  const base = String(baseUrl).replace(/\/+$/, '');
  const results = [];
  const check = async (name, fn) => {
    try {
      const detail = await fn();
      results.push({ name, ok: true });
      log(`PASS ${name}${detail ? ` (${detail})` : ''}`);
      return true;
    } catch (e) {
      results.push({ name, ok: false, error: e.message });
      log(`FAIL ${name}: ${e.message}`);
      return false;
    }
  };
  const getJson = async (path) => {
    const res = await fetch(base + path, { headers: { 'User-Agent': UA } });
    if (res.status !== 200) throw new Error(`${path} -> ${res.status}`);
    return res.json();
  };

  await check('GET /api/health', async () => {
    const j = await getJson('/api/health');
    if (j.ok !== true) throw new Error('ok !== true');
  });
  await check('GET /api/public/categories', async () => {
    const j = await getJson('/api/public/categories');
    if (!Array.isArray(j.items)) throw new Error('items missing');
    return `${j.items.length} roots`;
  });
  let first;
  await check('GET /api/public/products', async () => {
    const j = await getJson('/api/public/products');
    if (!Array.isArray(j.items)) throw new Error('items missing');
    first = j.items[0];
    return `${j.total} total`;
  });
  let offer;
  await check('GET /api/public/products/:slug', async () => {
    if (!first) throw new Error('no products to inspect');
    const j = await getJson(`/api/public/products/${first.slug}`);
    if (!j.product || j.product.slug !== first.slug) throw new Error('product mismatch');
    if (!Array.isArray(j.offers)) throw new Error('offers missing');
    offer = j.offers[0];
    return `${j.offers.length} offers`;
  });
  await check('GET /go/:offerId -> 302', async () => {
    if (!offer) throw new Error('no offer to click');
    const res = await fetch(base + offer.goUrl, { redirect: 'manual', headers: { 'User-Agent': UA } });
    if (res.status !== 302) throw new Error(`status ${res.status}`);
    const loc = res.headers.get('location') || '';
    if (!/^https?:\/\//.test(loc)) throw new Error(`bad Location ${loc}`);
    return new URL(loc).hostname;
  });

  const failed = results.filter((r) => !r.ok);
  return { ok: failed.length === 0, results };
}

module.exports = { runSmoke };

if (require.main === module) {
  const url = process.argv[2];
  if (!url) { console.error('usage: node scripts/smoke.js <baseUrl>'); process.exit(2); }
  runSmoke(url).then((r) => process.exit(r.ok ? 0 : 1)).catch((e) => { console.error(e); process.exit(1); });
}

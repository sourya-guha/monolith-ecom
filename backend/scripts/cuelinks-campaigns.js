// Pull every Cuelinks campaign for India and rank the health & wellness ones.
// Usage: node scripts/cuelinks-campaigns.js [outDir]
//   Writes campaigns-all.json and campaigns-health.csv to outDir (default: ./data).
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');

const BASE = 'https://developers.cuelinks.com/pub_api/v3';
const KEY = process.env.CUELINKS_API_KEY;
if (!KEY) { console.error('CUELINKS_API_KEY missing in .env'); process.exit(1); }

const HEALTH_WORDS = [
  'health', 'wellness', 'well being', 'wellbeing', 'fitness', 'nutrition', 'supplement',
  'protein', 'vitamin', 'pharma', 'medic', 'ayur', 'sport', 'gym', 'yoga', 'sleep',
  'mattress', 'personal care', 'beauty', 'grooming', 'diet', 'organic', 'herbal',
];

const api = async (p, params = {}) => {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${BASE}${p}?${qs}`, { headers: { Authorization: `Token ${KEY}` } });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
};

const isHealth = (c) => {
  const text = [c.name, c.domain, ...(c.categories || []).map((x) => x.name)].join(' ').toLowerCase();
  return HEALTH_WORDS.some((w) => text.includes(w));
};

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

(async () => {
  const outDir = path.resolve(process.argv[2] || 'data');
  fs.mkdirSync(outDir, { recursive: true });

  const all = [];
  let page = 1;
  for (;;) {
    const { data, meta } = await api('/campaigns', { country_id: 252, per_page: 500, page });
    all.push(...data);
    process.stdout.write(`page ${page}/${meta.total_pages} (${all.length}/${meta.total})\r`);
    if (!meta.next_page) break;
    page = meta.next_page;
  }
  console.log(`\nFetched ${all.length} campaigns`);
  fs.writeFileSync(path.join(outDir, 'campaigns-all.json'), JSON.stringify(all, null, 2));

  // Category overview across all campaigns
  const catCount = {};
  all.forEach((c) => (c.categories || []).forEach((x) => (catCount[x.name] = (catCount[x.name] || 0) + 1)));
  console.log('\nTop categories:');
  Object.entries(catCount).sort((a, b) => b[1] - a[1]).slice(0, 40)
    .forEach(([n, k]) => console.log(`  ${String(k).padStart(4)}  ${n}`));

  // Health & wellness: usable (open/approved) first, then by 90-day EPC
  const usable = (s) => (s === 'open' || s === 'approved' ? 1 : 0);
  const health = all.filter(isHealth).sort((a, b) =>
    usable(b.access_status) - usable(a.access_status) ||
    (parseFloat(b.epc_90d) || 0) - (parseFloat(a.epc_90d) || 0));

  const cols = ['id', 'name', 'domain', 'access_status', 'campaign_type', 'payout_type', 'payout',
    'cookie_duration', 'epc_7d', 'epc_90d', 'deeplink_allowed', 'sub_ids_allowed', 'categories'];
  const rows = health.map((c) => cols.map((k) =>
    csvCell(k === 'categories' ? (c.categories || []).map((x) => x.name).join('; ') : c[k])).join(','));
  fs.writeFileSync(path.join(outDir, 'campaigns-health.csv'), [cols.join(','), ...rows].join('\n'));

  console.log(`\nHealth & wellness campaigns: ${health.length} (saved to ${outDir})`);
  console.table(health.slice(0, 60).map((c) => ({
    name: c.name.slice(0, 28), status: c.access_status, type: c.campaign_type,
    payout: `${c.payout ?? ''} ${c.payout_type ?? ''}`.trim(), cookie: c.cookie_duration,
    epc90: c.epc_90d, cats: (c.categories || []).map((x) => x.name).join('; ').slice(0, 40),
  })));
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });

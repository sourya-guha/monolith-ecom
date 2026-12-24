'use client';

import { useEffect, useState } from 'react';
import { adminApi, type AnalyticsSummary } from '../../lib/api';
import PriceRefreshCard from '../prices/PriceRefreshCard';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const DAY = 24 * 3600 * 1000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

function ClicksChart({ data }: { data: AnalyticsSummary['clicksByDay'] }) {
  const W = 700, H = 180, pad = 24;
  const max = Math.max(1, ...data.map((d) => d.clicks));
  const bw = (W - pad * 2) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full" role="img" aria-label="Clicks per day">
      <line x1={pad} y1={H} x2={W - pad} y2={H} stroke="currentColor" strokeOpacity={0.3} />
      {data.map((d, i) => {
        const h = (d.clicks / max) * (H - 20);
        return (
          <rect key={d.date} x={pad + i * bw + 1} y={H - h} width={Math.max(1, bw - 2)} height={h} className="fill-primary">
            <title>{`${d.date}: ${d.clicks} click${d.clicks === 1 ? '' : 's'}`}</title>
          </rect>
        );
      })}
      <text x={pad} y={H + 15} fontSize="11" fill="currentColor" opacity={0.6}>{data[0].date}</text>
      <text x={W - pad} y={H + 15} fontSize="11" textAnchor="end" fill="currentColor" opacity={0.6}>{data[data.length - 1].date}</text>
      <text x={pad} y={12} fontSize="11" fill="currentColor" opacity={0.6}>max {max}</text>
    </svg>
  );
}

export default function AdminDashboard() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const to = new Date();
    const from = new Date(to.getTime() - (days - 1) * DAY);
    adminApi.getAnalyticsSummary(iso(from), iso(to))
      .then((r) => { if (!cancelled) { setData(r); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load analytics'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days]);

  const t = data?.totals;
  const tiles = t ? [
    { label: 'Clicks', value: t.clicks.toLocaleString('en-IN') },
    { label: 'Conversions', value: t.conversions.toLocaleString('en-IN') },
    { label: 'Commission', value: inr.format(t.commission) },
    { label: 'EPC', value: inr.format(t.clicks ? t.commission / t.clicks : 0) },
  ] : [];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <select
          className="select select-bordered select-sm"
          value={days}
          aria-label="Date range"
          onChange={(e) => { setLoading(true); setDays(Number(e.target.value)); }}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      <PriceRefreshCard />

      {error && <div className="alert alert-error mb-3 py-2 text-sm">{error}</div>}
      {loading && <div className="py-12 text-center"><span className="loading loading-spinner loading-md" /></div>}

      {!loading && data && t && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((k) => (
              <div key={k.label} className="rounded-lg bg-base-100 p-4 shadow-sm">
                <div className="text-xs uppercase opacity-60">{k.label}</div>
                <div className="text-2xl font-bold">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="mb-6 rounded-lg bg-base-100 p-4 shadow-sm">
            <h2 className="mb-2 font-semibold">Clicks per day</h2>
            {data.clicksByDay.length && t.clicks > 0
              ? <ClicksChart data={data.clicksByDay} />
              : <p className="py-8 text-center opacity-60">No clicks yet</p>}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
              <h2 className="p-4 pb-0 font-semibold">Top products</h2>
              <table className="table table-sm">
                <thead><tr><th>Product</th><th className="text-right">Clicks</th></tr></thead>
                <tbody>
                  {data.topProducts.map((p) => (
                    <tr key={p.productId}><td>{p.title}</td><td className="text-right">{p.clicks}</td></tr>
                  ))}
                  {!data.topProducts.length && <tr><td colSpan={2} className="text-center opacity-60">No clicks yet</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
              <h2 className="p-4 pb-0 font-semibold">Top stores</h2>
              <table className="table table-sm">
                <thead><tr><th>Store</th><th className="text-right">Clicks</th><th className="text-right">Conv.</th><th className="text-right">Commission</th></tr></thead>
                <tbody>
                  {data.byStore.slice(0, 10).map((s) => (
                    <tr key={s.storeId || s.name}>
                      <td>{s.name}</td><td className="text-right">{s.clicks}</td><td className="text-right">{s.conversions}</td>
                      <td className="text-right">{inr.format(s.commission)}</td>
                    </tr>
                  ))}
                  {!data.byStore.length && <tr><td colSpan={4} className="text-center opacity-60">No clicks yet</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

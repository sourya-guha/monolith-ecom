import type { PriceHistory } from '../../lib/catalog';
import { formatINR } from '../../lib/format';

const W = 640;
const H = 200;
const PAD = { top: 16, right: 16, bottom: 28, left: 64 };

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Lowest price across stores over time: each point updates one offer, the line follows the minimum. */
function lowestSeries(points: PriceHistory['points']) {
  const latest = new Map<string, number>();
  const out: { t: number; price: number }[] = [];
  for (const p of [...points].sort((a, b) => +new Date(a.at) - +new Date(b.at))) {
    latest.set(String(p.offerId), p.price);
    out.push({ t: +new Date(p.at), price: Math.min(...latest.values()) });
  }
  return out;
}

export default function PriceChart({ history }: { history: PriceHistory }) {
  if (history.points.length < 2) return null;
  const series = lowestSeries(history.points);
  const t0 = series[0].t;
  const t1 = series[series.length - 1].t;
  const lo = Math.min(...series.map((s) => s.price));
  const hi = Math.max(...series.map((s) => s.price));
  const span = hi - lo || Math.max(1, hi * 0.1);
  const yMin = lo - span * 0.15;
  const yMax = hi + span * 0.15;
  const x = (t: number) => PAD.left + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const d = series.map((s, i) => `${i ? 'L' : 'M'}${x(s.t).toFixed(1)},${y(s.price).toFixed(1)}`).join(' ');
  const last = series[series.length - 1];
  const stats = [
    { label: 'Lowest', value: history.min },
    { label: 'Average', value: history.avg },
    { label: 'Latest', value: history.current },
  ];

  return (
    <figure className="rounded-2xl border border-teal-deep/10 bg-white p-4 shadow-soft">
      <dl className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-mist px-3 py-2">
            <dt className="text-xs text-ink-soft">{s.label}</dt>
            <dd className="font-semibold text-ink tabular-nums">{s.value != null ? formatINR(s.value) : '—'}</dd>
          </div>
        ))}
      </dl>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-4 h-auto w-full"
        role="img"
        aria-label={`Lowest price from ${day(new Date(t0).toISOString())} to ${day(new Date(t1).toISOString())}: between ${formatINR(lo)} and ${formatINR(hi)}, latest ${formatINR(last.price)}.`}
      >
        {[hi, lo].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#E3EBE5" strokeDasharray="4 4" />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#4A5753" className="tabular-nums">{formatINR(v)}</text>
          </g>
        ))}
        <path d={d} fill="none" stroke="#1F4E4A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(last.t)} cy={y(last.price)} r="4" fill="#1F4E4A" />
        <text x={PAD.left} y={H - 8} fontSize="12" fill="#4A5753">{day(new Date(t0).toISOString())}</text>
        <text x={W - PAD.right} y={H - 8} fontSize="12" fill="#4A5753" textAnchor="end">{day(new Date(t1).toISOString())}</text>
      </svg>
      <figcaption className="mt-2 text-xs text-ink-soft">Lowest price across stores over the last 12 months.</figcaption>
    </figure>
  );
}

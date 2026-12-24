import type { PriceHistoryAll, PriceHistoryRange, PricePoint, PriceRange } from '../../lib/catalog';
import { formatINR } from '../../lib/format';

const W = 640;
const H = 200;
const PAD = { top: 16, right: 16, bottom: 28, left: 64 };
const LABEL: Record<PriceRange, string> = { '1m': '1M', '3m': '3M', '6m': '6M', all: 'All' };
const ORDER: PriceRange[] = ['1m', '3m', '6m', 'all'];
const STORE_COLORS = ['#1F4E4A', '#C2773A', '#5B7FB5', '#8A5A9E', '#3F8F5A', '#B54A4A'];

const day = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
const ms = (iso: string) => +new Date(iso);

type Step = { t: number; price: number | null };

/** Per offer: ascending points (price holds until the next one). */
function byOffer(points: PricePoint[]) {
  const m = new Map<string, PricePoint[]>();
  for (const p of points) {
    const k = String(p.offerId);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(p);
  }
  for (const s of m.values()) s.sort((a, b) => ms(a.at) - ms(b.at));
  return m;
}

/** Lowest in-stock price at every change time; null = nothing in stock. */
function lowestSteps(points: PricePoint[]): Step[] {
  const series = byOffer(points);
  const times = [...new Set(points.map((p) => ms(p.at)))].sort((a, b) => a - b);
  return times.map((t) => {
    let lo: number | null = null;
    for (const s of series.values()) {
      let v: PricePoint | null = null;
      for (const p of s) { if (ms(p.at) <= t) v = p; else break; }
      if (v && v.inStock && (lo == null || v.price < lo)) lo = v.price;
    }
    return { t, price: lo };
  });
}

/** One store's steps; out-of-stock = null (a gap). */
function storeSteps(points: PricePoint[]): Step[] {
  return [...points].sort((a, b) => ms(a.at) - ms(b.at)).map((p) => ({ t: ms(p.at), price: p.inStock ? p.price : null }));
}

/** SVG path of a step series ending at t1; null values break the line. */
function stepPath(steps: Step[], t1: number, x: (t: number) => number, y: (v: number) => number) {
  let d = '';
  let open = false;
  steps.forEach((s, i) => {
    const next = i + 1 < steps.length ? steps[i + 1].t : t1;
    if (s.price == null) { open = false; return; }
    const yy = y(s.price).toFixed(1);
    d += open ? ` V${yy}` : ` M${x(s.t).toFixed(1)},${yy}`;
    d += ` H${x(next).toFixed(1)}`;
    open = true;
  });
  return d.trim();
}

function Panel({ h, id }: { h: PriceHistoryRange; id: string }) {
  const lowest = lowestSteps(h.points);
  const stores = new Map<string, PricePoint[]>();
  for (const p of h.points) {
    const k = String(p.storeId ?? p.offerId);
    if (!stores.has(k)) stores.set(k, []);
    stores.get(k)!.push(p);
  }
  const t0 = Math.min(...h.points.map((p) => ms(p.at)));
  const t1 = Math.max(...h.points.map((p) => ms(p.at)));
  const prices = h.points.map((p) => p.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const span = hi - lo || Math.max(1, hi * 0.1);
  const yMin = lo - span * 0.15;
  const yMax = hi + span * 0.15;
  const x = (t: number) => PAD.left + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);

  // shaded bands where nothing was in stock
  const bands: { a: number; b: number }[] = [];
  lowest.forEach((s, i) => {
    if (s.price != null) return;
    const b = i + 1 < lowest.length ? lowest[i + 1].t : t1;
    if (b > s.t) bands.push({ a: s.t, b });
  });
  const storeName = new Map(h.stores.map((s) => [String(s.id), s.name]));
  const storeList = [...stores.entries()].map(([k, pts], i) => ({ k, pts, name: storeName.get(k) || 'Store', color: STORE_COLORS[i % STORE_COLORS.length] }));
  const stats = [
    { label: 'Lowest', value: h.min },
    { label: 'Average', value: h.avg },
    { label: 'Current', value: h.current },
  ];

  return (
    <div className={`pc-panel pc-panel-${h.range}`} id={`${id}-panel-${h.range}`}>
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
        aria-label={`Price from ${day(t0)} to today: lowest ${h.min != null ? formatINR(h.min) : 'unknown'}, current ${h.current != null ? formatINR(h.current) : 'out of stock'}.`}
      >
        {bands.map((b) => (
          <rect key={b.a} x={x(b.a)} y={PAD.top} width={Math.max(1, x(b.b) - x(b.a))} height={H - PAD.top - PAD.bottom} fill="#E9ECEB">
            <title>{`Out of stock ${day(b.a)} – ${day(b.b)}`}</title>
          </rect>
        ))}
        {[hi, lo].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#E3EBE5" strokeDasharray="4 4" />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#4A5753" className="tabular-nums">{formatINR(v)}</text>
          </g>
        ))}
        <g className="pc-lowest">
          <path d={stepPath(lowest, t1, x, y)} fill="none" stroke="#1F4E4A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        </g>
        <g className="pc-stores">
          {storeList.map((s) => (
            <path key={s.k} d={stepPath(storeSteps(s.pts), t1, x, y)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
          ))}
        </g>
        <text x={PAD.left} y={H - 8} fontSize="12" fill="#4A5753">{day(t0)}</text>
        <text x={W - PAD.right} y={H - 8} fontSize="12" fill="#4A5753" textAnchor="end">Today</text>
      </svg>
      <ul className="pc-legend mt-2 flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        {storeList.map((s) => (
          <li key={s.k} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2 w-4 rounded-full" style={{ background: s.color }} />{s.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * FR-36. Server-rendered; the range switch and "By store" use radio / checkbox inputs + CSS,
 * so they work without JavaScript and the page stays ISR.
 */
export default function PriceChart({ history, id = 'pc' }: { history: PriceHistoryAll; id?: string }) {
  const ranges = ORDER.filter((r) => history.byRange[r] && history.byRange[r]!.points.length > 0);
  if (!ranges.length) return null;
  const def = ranges.includes(history.defaultRange) ? history.defaultRange : ranges[ranges.length - 1];
  const multiStore = (history.byRange[def]?.stores.length || 0) > 1;
  const btn = 'cursor-pointer rounded-full border border-teal-deep/15 px-3 py-1 text-sm text-teal-deep hover:bg-mist';
  const css = [
    `.${id} .pc-panel{display:none}`,
    ...ranges.map((r) => `.${id}:has(#${id}-r-${r}:checked) .pc-panel-${r}{display:block}`),
    ...ranges.map((r) => `.${id}:has(#${id}-r-${r}:checked) label[for="${id}-r-${r}"]{background:#1F4E4A;color:#fff}`),
    ...ranges.map((r) => `.${id}:has(#${id}-r-${r}:focus-visible) label[for="${id}-r-${r}"]{outline:2px solid #1F4E4A;outline-offset:2px}`),
    `.${id}:has(#${id}-bystore:focus-visible) label[for="${id}-bystore"]{outline:2px solid #1F4E4A;outline-offset:2px}`,
    `.${id} .pc-stores,.${id} .pc-legend{display:none}`,
    `.${id}:has(#${id}-bystore:checked) .pc-stores{display:inline}`,
    `.${id}:has(#${id}-bystore:checked) .pc-legend{display:flex}`,
    `.${id}:has(#${id}-bystore:checked) .pc-lowest{display:none}`,
    `.${id}:has(#${id}-bystore:checked) label[for="${id}-bystore"]{background:#1F4E4A;color:#fff}`,
  ].join('\n');

  return (
    <figure className={`${id} rounded-2xl border border-teal-deep/10 bg-white p-4 shadow-soft`}>
      <style>{css}</style>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <fieldset className="flex gap-1.5">
          <legend className="sr-only">Time range</legend>
          {ranges.map((r) => (
            <span key={r}>
              <input type="radio" name={`${id}-range`} id={`${id}-r-${r}`} className="sr-only" defaultChecked={r === def} />
              <label htmlFor={`${id}-r-${r}`} className={btn}>{LABEL[r]}</label>
            </span>
          ))}
        </fieldset>
        {multiStore && (
          <span>
            <input type="checkbox" id={`${id}-bystore`} className="sr-only" />
            <label htmlFor={`${id}-bystore`} className={btn}>By store</label>
          </span>
        )}
      </div>
      {ranges.map((r) => <Panel key={r} h={history.byRange[r]!} id={id} />)}
      <figcaption className="mt-2 text-xs text-ink-soft">
        Lowest in-stock price across stores, from each price change to today. Shaded: out of stock everywhere.
      </figcaption>
    </figure>
  );
}

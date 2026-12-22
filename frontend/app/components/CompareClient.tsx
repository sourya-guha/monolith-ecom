'use client';

import Image from 'next/image';
import Link from 'next/link';
import { X } from 'lucide-react';
import type { SpecField } from '../lib/api';
import { formatINR } from '../lib/format';
import { useCompare } from '../lib/storage';
import { useProductsBySlugs, type CompareItem } from '../lib/useProducts';
import ScoreBadge from './ScoreBadge';

type Cell = string | number | boolean | null | undefined;
interface Row { key: string; label: string; unit?: string; values: Cell[]; better?: 'high' | 'low'; format?: (v: number) => string }

function best(values: Cell[], better?: 'high' | 'low'): Set<number> {
  const out = new Set<number>();
  if (!better) return out;
  const nums = values.map((v) => (typeof v === 'number' ? v : null));
  const valid = nums.filter((n): n is number => n != null);
  if (valid.length < 2) return out;
  const target = better === 'high' ? Math.max(...valid) : Math.min(...valid);
  if (valid.every((n) => n === target)) return out;
  nums.forEach((n, i) => { if (n === target) out.add(i); });
  return out;
}

function show(v: Cell, unit?: string, format?: (n: number) => string) {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number' && format) return format(v);
  return `${v}${unit ? ` ${unit}` : ''}`;
}

function buildRows(items: CompareItem[]): Row[] {
  const sameCategory = new Set(items.map((i) => i.category?.slug)).size === 1;
  const fields = new Map<string, SpecField>();
  items.forEach((i) => i.specFields.forEach((f) => { if (!fields.has(f.key)) fields.set(f.key, f); }));
  const keys: string[] = [];
  items.forEach((i) => Object.keys(i.specs).forEach((k) => { if (!keys.includes(k)) keys.push(k); }));
  const specRows: Row[] = keys.map((k) => {
    const f = sameCategory ? fields.get(k) : undefined;
    return {
      key: `spec.${k}`,
      label: f?.label || k.replace(/[_-]/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
      unit: f?.unit,
      values: items.map((i) => i.specs[k]),
      better: f?.compareBetter,
    };
  });
  const metricLabel = items.find((i) => i.valueMetricLabel)?.valueMetricLabel;
  const rows: Row[] = [
    { key: 'price', label: 'Lowest price', values: items.map((i) => i.lowestPrice), better: 'low', format: formatINR },
    { key: 'score', label: 'Sanavia Score', values: items.map((i) => i.sanaviaScore), better: 'high', format: (n) => `${Math.round(n)}/100` },
  ];
  if (metricLabel && sameCategory) {
    rows.push({ key: 'value', label: metricLabel, values: items.map((i) => i.valueMetric), better: 'low', format: formatINR });
  }
  return [...rows, ...specRows];
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-teal-deep/20 bg-white p-10 text-center">
      <p className="text-ink-soft">{text}</p>
      <Link href="/products" className="mt-4 inline-block rounded-full bg-teal-deep px-5 py-2 text-sm font-medium text-white hover:opacity-90">Browse products</Link>
    </div>
  );
}

export default function CompareClient() {
  const compare = useCompare();
  const { items, loading, failed } = useProductsBySlugs(compare.items);

  if (compare.count === 0) return <EmptyState text="You haven’t added any products to compare yet. Use the compare button on a product to add it (up to 4)." />;
  if (loading) return <p className="text-ink-soft" role="status">Loading comparison…</p>;
  if (failed) return <EmptyState text="We couldn’t load your comparison just now. Please try again in a moment." />;
  if (items.length === 0) return <EmptyState text="The products in your compare list are no longer available." />;

  const rows = buildRows(items);
  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-teal-deep/10 bg-white">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-40 p-3 text-left font-medium text-ink-soft"><span className="sr-only">Attribute</span></th>
              {items.map((p) => (
                <th key={p.slug} scope="col" className="min-w-44 p-3 text-left align-top">
                  <div className="relative aspect-[4/3] w-full bg-mist">
                    {p.image && <Image src={p.image} alt={p.title} fill sizes="200px" className="object-contain p-2" unoptimized />}
                  </div>
                  <Link href={`/p/${p.slug}`} className="mt-2 block font-semibold text-teal-deep hover:underline">{p.title}</Link>
                  <button
                    type="button"
                    onClick={() => compare.remove(p.slug)}
                    aria-label={`Remove ${p.title} from compare`}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-normal text-ink-soft hover:text-score-red"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const winners = best(r.values, r.better);
              return (
                <tr key={r.key} className="border-t border-teal-deep/10">
                  <th scope="row" className="p-3 text-left font-medium text-ink-soft">{r.label}</th>
                  {r.values.map((v, i) => (
                    <td key={items[i].slug} className={`p-3 tabular-nums ${winners.has(i) ? 'bg-score-green/10 font-semibold text-ink' : 'text-ink'}`}>
                      {r.key === 'score' && typeof v === 'number' ? <ScoreBadge score={v} /> : show(v, r.unit, r.format)}
                      {winners.has(i) && <span className="sr-only"> (best)</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={compare.clear} className="mt-4 text-sm text-ink-soft underline hover:text-score-red">Clear comparison</button>
    </div>
  );
}

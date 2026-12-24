'use client';

// Client side of the finder: every control writes to the URL (router.push, so the
// back button restores the previous filters) and the server page re-renders.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { SlidersHorizontal, X } from 'lucide-react';
import type { SpecField } from '../../lib/api';
import type { StoreRef } from '../../lib/types';
import CategoryOptions, { type PickerCategory } from '../CategoryOptions';
import {
  GOAL_OPTIONS, SORT_OPTIONS, finderHref, formatRange, parseRange, splitList, withChanges, type FinderParams,
} from '../../lib/finder';

type Changes = Record<string, string | null>;
type ChangeArg = Changes | ((latest: FinderParams) => Changes);

interface FinderCtx {
  params: FinderParams;
  pending: boolean;
  navigate: (changes: ChangeArg) => void;
}

const Ctx = createContext<FinderCtx | null>(null);

function useFinder() {
  const c = useContext(Ctx);
  if (!c) throw new Error('Finder components must be inside <FinderProvider>');
  return c;
}

export function FinderProvider({ params, basePath = '/products', children }: { params: FinderParams; basePath?: string; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Latest intended state: covers several quick changes made before the server responds.
  const latest = useRef(params);
  useEffect(() => { latest.current = params; }, [params]);

  const navigate = useCallback((arg: ChangeArg) => {
    const changes = typeof arg === 'function' ? arg(latest.current) : arg;
    const next = withChanges(latest.current, changes);
    latest.current = next;
    startTransition(() => router.push(finderHref(next, {}, basePath), { scroll: false }));
  }, [router, basePath]);

  return <Ctx.Provider value={{ params, pending, navigate }}>{children}</Ctx.Provider>;
}

/** Dims the results while the next page of results is loading. */
export function FinderResults({ children }: { children: ReactNode }) {
  const { pending } = useFinder();
  return (
    <div aria-busy={pending} className={`transition-opacity ${pending ? 'opacity-50' : ''}`}>
      {children}
    </div>
  );
}

export function SortSelect() {
  const { params, navigate } = useFinder();
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor={id} className="text-ink-soft">Sort by</label>
      <select
        id={id}
        value={params.sort || 'score'}
        onChange={(e) => navigate({ sort: e.target.value === 'score' ? null : e.target.value })}
        className={`${field} w-auto`}
      >
        {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

/** Local input state that commits to the URL after `delay` ms and follows URL changes (back button). */
function useDebounced(value: string, commit: (v: string) => void, delay = 400) {
  const [local, setLocal] = useState(value);
  const [seen, setSeen] = useState(value);
  const [dirty, setDirty] = useState(false);
  if (value !== seen) {
    setSeen(value);
    if (!dirty) setLocal(value);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const commitRef = useRef(commit);
  useEffect(() => { commitRef.current = commit; });
  useEffect(() => () => clearTimeout(timer.current), []);
  const onChange = (v: string) => {
    setLocal(v);
    setDirty(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setDirty(false); commitRef.current(v); }, delay);
  };
  return [local, onChange] as const;
}

const field =
  'h-10 w-full rounded-xl border border-teal-deep/20 bg-white px-3 text-sm text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-deep';
const legend = 'mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft';

function NumberBox({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [local, onChange] = useDebounced(value, onCommit);
  return (
    <label className="block min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <input type="number" inputMode="decimal" min={0} placeholder={label.split(' ')[0]} value={local}
        onChange={(e) => onChange(e.target.value)} className={field} aria-label={label} />
    </label>
  );
}

function SpecFilter({ f }: { f: SpecField }) {
  const { params, navigate } = useFinder();
  const key = `spec.${f.key}`;
  const id = useId();
  const unit = f.unit ? ` (${f.unit})` : '';
  if (f.type === 'number') {
    const r = parseRange(params[key]);
    const set = (side: 'min' | 'max') => (v: string) => navigate((p) => {
      const cur = parseRange(p[key]);
      return { [key]: side === 'min' ? formatRange(v, cur.max) : formatRange(cur.min, v) };
    });
    return (
      <fieldset>
        <legend className={legend}>{f.label}{unit}</legend>
        <div className="flex items-center gap-2">
          <NumberBox label={`Min ${f.label}`} value={r.min} onCommit={set('min')} />
          <span aria-hidden="true" className="text-ink-soft">–</span>
          <NumberBox label={`Max ${f.label}`} value={r.max} onCommit={set('max')} />
        </div>
      </fieldset>
    );
  }
  if (f.type === 'bool') {
    return (
      <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
        <input type="checkbox" className="h-4 w-4 accent-teal-deep" checked={params[key] === 'true'}
          onChange={(e) => navigate({ [key]: e.target.checked ? 'true' : null })} />
        {f.label}
      </label>
    );
  }
  if (f.type === 'enum' && f.enumValues?.length) {
    return (
      <div>
        <label htmlFor={id} className={`block ${legend}`}>{f.label}{unit}</label>
        <select id={id} value={params[key] || ''} onChange={(e) => navigate({ [key]: e.target.value || null })} className={field}>
          <option value="">Any</option>
          {f.enumValues.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </div>
    );
  }
  return null;
}

export interface FilterPanelProps {
  /** Flat list incl. groups; the select shows types only, grouped (FR-47). */
  categories: PickerCategory[];
  specFields: SpecField[];
  brands: { name: string; count: number }[];
  stores: StoreRef[];
  priceRange: { min: number | null; max: number | null };
  activeCount: number;
  /** Hide the category select (category landing pages fix the category). */
  lockCategory?: boolean;
}

export function FilterPanel({ categories, specFields, brands, stores, priceRange, activeCount, lockCategory }: FilterPanelProps) {
  const { params, navigate } = useFinder();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const ids = { q: useId(), cat: useId(), goal: useId(), store: useId() };

  const [q, setQ] = useDebounced(params.q || '', (v) => navigate({ q: v.trim() || null }));

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const selectedBrands = splitList(params.brand);
  const brandList = [...brands];
  for (const b of selectedBrands) if (!brandList.some((x) => x.name === b)) brandList.push({ name: b, count: 0 });
  const toggleBrand = (name: string) => navigate((p) => {
    const cur = splitList(p.brand);
    const next = cur.includes(name) ? cur.filter((b) => b !== name) : [...cur, name];
    return { brand: next.length ? next.join(',') : null };
  });
  const filterable = specFields.filter((f) => f.filterable && f.type !== 'text');
  const pricePh = (v: number | null, fallback: string) => (v != null ? `₹${Math.round(v)}` : fallback);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="finder-filters"
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-teal-deep/20 bg-white px-4 text-sm font-semibold text-teal-deep lg:hidden"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters{activeCount ? ` (${activeCount})` : ''}
      </button>

      {open && <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}

      <div
        id="finder-filters"
        role={open ? 'dialog' : undefined}
        aria-modal={open ? true : undefined}
        aria-label="Filters"
        className={`fixed inset-y-0 left-0 z-50 w-[85vw] max-w-sm overflow-y-auto bg-cream p-5 shadow-lift transition-transform lg:static lg:z-auto lg:w-auto lg:max-w-none lg:translate-x-0 lg:overflow-visible lg:bg-transparent lg:p-0 lg:shadow-none lg:visible ${open ? 'translate-x-0' : '-translate-x-full invisible'}`}
      >
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <h2 className="font-heading text-lg font-semibold text-teal-deep">Filters</h2>
          <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Close filters"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-mist">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6">
          <div>
            <label htmlFor={ids.q} className={`block ${legend}`}>Search</label>
            <input id={ids.q} type="search" value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Product or brand" className={field} />
          </div>

          {!lockCategory && (
            <div>
              <label htmlFor={ids.cat} className={`block ${legend}`}>Category</label>
              <select id={ids.cat} value={params.category || ''} onChange={(e) => navigate({ category: e.target.value || null })} className={field}>
                <option value="">All categories</option>
                <CategoryOptions categories={categories} valueKey="slug" />
              </select>
            </div>
          )}

          <div>
            <label htmlFor={ids.goal} className={`block ${legend}`}>Goal</label>
            <select id={ids.goal} value={params.goal || ''} onChange={(e) => navigate({ goal: e.target.value || null })} className={field}>
              <option value="">Any goal</option>
              {GOAL_OPTIONS.map((g) => <option key={g.slug} value={g.slug}>{g.label}</option>)}
            </select>
          </div>

          <fieldset>
            <legend className={legend}>Price (₹)</legend>
            <div className="flex items-center gap-2">
              <PriceBox label="Min price" placeholder={pricePh(priceRange.min, 'Min')} value={params.minPrice || ''} onCommit={(v) => navigate({ minPrice: v || null })} />
              <span aria-hidden="true" className="text-ink-soft">–</span>
              <PriceBox label="Max price" placeholder={pricePh(priceRange.max, 'Max')} value={params.maxPrice || ''} onCommit={(v) => navigate({ maxPrice: v || null })} />
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-teal-deep" checked={params.inStock === 'true'}
              onChange={(e) => navigate({ inStock: e.target.checked ? 'true' : null })} />
            In stock only
          </label>

          {filterable.length > 0 && (
            <div className="space-y-5 border-t border-teal-deep/10 pt-5">
              {filterable.map((f) => <SpecFilter key={f.key} f={f} />)}
            </div>
          )}

          {brandList.length > 0 && (
            <fieldset className="border-t border-teal-deep/10 pt-5">
              <legend className={legend}>Brand</legend>
              <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {brandList.map((b) => (
                  <li key={b.name}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                      <input type="checkbox" className="h-4 w-4 accent-teal-deep" checked={selectedBrands.includes(b.name)} onChange={() => toggleBrand(b.name)} />
                      <span className="flex-1 truncate">{b.name}</span>
                      {b.count > 0 && <span className="text-xs text-ink-soft tabular-nums">{b.count}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          {stores.length > 0 && (
            <div className="border-t border-teal-deep/10 pt-5">
              <label htmlFor={ids.store} className={`block ${legend}`}>Store</label>
              <select id={ids.store} value={params.store || ''} onChange={(e) => navigate({ store: e.target.value || null })} className={field}>
                <option value="">Any store</option>
                {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
              </select>
            </div>
          )}

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => navigate((p) => Object.fromEntries(Object.keys(p).filter((k) => k !== 'sort' && !(lockCategory && k === 'category')).map((k) => [k, null])))}
              className="text-sm font-semibold text-teal-deep underline"
            >
              Clear all filters
            </button>
          )}

          <button type="button" onClick={() => setOpen(false)}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-teal-deep text-sm font-semibold text-cream lg:hidden">
            Show results
          </button>
        </div>
      </div>
    </>
  );
}

function PriceBox({ label, placeholder, value, onCommit }: { label: string; placeholder: string; value: string; onCommit: (v: string) => void }) {
  const [local, onChange] = useDebounced(value, (v) => onCommit(v.trim() !== '' && Number.isFinite(Number(v)) ? String(Number(v)) : ''));
  return (
    <input type="number" inputMode="numeric" min={0} aria-label={label} placeholder={placeholder} value={local}
      onChange={(e) => onChange(e.target.value)} className={`${field} min-w-0 flex-1`} />
  );
}

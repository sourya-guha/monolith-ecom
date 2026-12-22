// URL state for the finder (/products). Pure helpers, safe on server and client.

export type FinderParams = Record<string, string>;

export const GOAL_OPTIONS = [
  { slug: 'heart-bp', label: 'Heart & BP' },
  { slug: 'fitness-muscle', label: 'Fitness & muscle' },
  { slug: 'sleep', label: 'Better sleep' },
  { slug: 'weight-diet', label: 'Weight & diet' },
  { slug: 'stress-mind', label: 'Stress & mind' },
  { slug: 'back-posture', label: 'Back & posture' },
  { slug: 'daily-nutrition', label: 'Daily nutrition' },
  { slug: 'elderly-care', label: 'Elderly care' },
] as const;

export const SORT_OPTIONS = [
  { value: 'score', label: 'Sanavia Score' },
  { value: 'value', label: 'Best value' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest' },
] as const;

/** Query keys the finder understands; anything else is dropped. */
const KNOWN = new Set(['category', 'goal', 'minPrice', 'maxPrice', 'brand', 'store', 'inStock', 'sort', 'q', 'page']);
export const isFinderKey = (k: string) => KNOWN.has(k) || (k.startsWith('spec.') && k.length > 5);

export function normalizeParams(sp: Record<string, string | string[] | undefined>): FinderParams {
  const out: FinderParams = {};
  for (const [k, v] of Object.entries(sp)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val !== undefined && val !== '' && isFinderKey(k)) out[k] = String(val).slice(0, 200);
  }
  return out;
}

export function toQuery(params: FinderParams): string {
  const qs = new URLSearchParams();
  for (const k of Object.keys(params).sort()) qs.set(k, params[k]);
  return qs.toString();
}

/**
 * Apply changes (null/'' deletes a key). Any change other than `page` resets
 * pagination; changing the category drops spec filters, which are per category.
 */
export function withChanges(params: FinderParams, changes: Record<string, string | null | undefined>): FinderParams {
  const next: FinderParams = { ...params };
  if ('category' in changes && changes.category !== params.category) {
    for (const k of Object.keys(next)) if (k.startsWith('spec.')) delete next[k];
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === undefined || v === '') delete next[k];
    else next[k] = v;
  }
  if (!('page' in changes)) delete next.page;
  if (next.page === '1') delete next.page;
  return next;
}

export function finderHref(params: FinderParams, changes: Record<string, string | null | undefined> = {}, base = '/products'): string {
  const q = toQuery(withChanges(params, changes));
  return q ? `${base}?${q}` : base;
}

/** `min:x`, `max:y` or `min:x,max:y` → bounds. */
export function parseRange(v: string | undefined): { min: string; max: string } {
  const out = { min: '', max: '' };
  for (const part of (v || '').split(',')) {
    const m = /^(min|max):(-?\d+(?:\.\d+)?)$/.exec(part.trim());
    if (m) out[m[1] as 'min' | 'max'] = m[2];
  }
  return out;
}

export function formatRange(min: string, max: string): string | null {
  const parts = [];
  if (min.trim() !== '' && Number.isFinite(Number(min))) parts.push(`min:${Number(min)}`);
  if (max.trim() !== '' && Number.isFinite(Number(max))) parts.push(`max:${Number(max)}`);
  return parts.length ? parts.join(',') : null;
}

export const splitList = (v: string | undefined) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

export interface ActiveFilter {
  /** Keys to remove when this filter is dropped. */
  keys: string[];
  label: string;
}

/** Human-readable list of active filters (used for chips and the "relax filters" hint). */
export function activeFilters(
  params: FinderParams,
  opts: { categoryName?: string; specLabels?: Record<string, { label: string; unit?: string }> } = {},
): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (params.q) out.push({ keys: ['q'], label: `“${params.q}”` });
  if (params.category) out.push({ keys: ['category'], label: opts.categoryName || params.category });
  if (params.goal) out.push({ keys: ['goal'], label: GOAL_OPTIONS.find((g) => g.slug === params.goal)?.label || params.goal });
  if (params.minPrice || params.maxPrice) {
    const label = params.minPrice && params.maxPrice ? `₹${params.minPrice}–₹${params.maxPrice}`
      : params.minPrice ? `Over ₹${params.minPrice}` : `Under ₹${params.maxPrice}`;
    out.push({ keys: ['minPrice', 'maxPrice'], label });
  }
  if (params.brand) out.push({ keys: ['brand'], label: splitList(params.brand).join(', ') });
  if (params.store) out.push({ keys: ['store'], label: `Store: ${params.store}` });
  if (params.inStock === 'true') out.push({ keys: ['inStock'], label: 'In stock' });
  for (const [k, v] of Object.entries(params)) {
    if (!k.startsWith('spec.')) continue;
    const meta = opts.specLabels?.[k.slice(5)];
    const name = meta?.label || k.slice(5);
    const unit = meta?.unit ? ` ${meta.unit}` : '';
    const r = parseRange(v);
    let label: string;
    if (r.min || r.max) label = r.min && r.max ? `${name}: ${r.min}–${r.max}${unit}` : r.min ? `${name} ≥ ${r.min}${unit}` : `${name} ≤ ${r.max}${unit}`;
    else if (v === 'true') label = name;
    else label = `${name}: ${v}`;
    out.push({ keys: [k], label });
  }
  return out;
}

export function withoutFilter(params: FinderParams, f: ActiveFilter): FinderParams {
  return withChanges(params, Object.fromEntries(f.keys.map((k) => [k, null])));
}

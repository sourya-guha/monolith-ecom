// Server-side reads of the public catalog API. Every helper returns a fallback
// instead of throwing, so `next build` works without the backend running.
import { apiBase } from './links';
import type { SpecField } from './api';
import type { OfferData, ProductCardData, StoreRef } from './types';

export interface CatalogCategory {
  _id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  intro?: string;
  faq?: { q: string; a: string }[];
  seo?: { title?: string; description?: string };
  specFields?: SpecField[];
  valueMetric?: { key: string | null; label?: string };
  goals?: string[];
  children?: CatalogCategory[];
}

export interface ProductList {
  items: ProductCardData[];
  page: number;
  total: number;
  totalPages: number;
  facets: { brands: { name: string; count: number }[]; priceRange: { min: number | null; max: number | null } };
}

export interface ProductDetail {
  _id: string;
  title: string;
  slug: string;
  brand?: string;
  images?: string[];
  summary?: string;
  description?: string;
  specs?: Record<string, string | number | boolean | null>;
  goals?: string[];
  scores?: Record<string, number>;
  sanaviaScore?: number | null;
  pros?: string[];
  cons?: string[];
  whoFor?: string;
  supplement?: {
    servingSizeG?: number;
    servingsPerPack?: number;
    proteinPerServingG?: number;
    fssaiLicense?: string;
    labTested?: boolean;
  };
  certifications?: string[];
  lowestPrice?: number | null;
  offerCount?: number;
  valueMetric?: number | null;
  updatedAt?: string;
  category: {
    name: string;
    slug: string;
    specFields?: SpecField[];
    scoreConfig?: { key: string; label: string }[];
    valueMetric?: { key: string | null; label?: string };
  } | null;
}

export interface ProductPageData { product: ProductDetail; offers: OfferData[]; similar: ProductCardData[] }

export interface PriceHistory {
  points: { offerId: string; price: number; at: string }[];
  min: number | null;
  max: number | null;
  avg: number | null;
  current: number | null;
}

export const EMPTY_LIST: ProductList = {
  items: [], page: 1, total: 0, totalPages: 0, facets: { brands: [], priceRange: { min: null, max: null } },
};

type FetchOpts = { revalidate?: number; tags?: string[] } | 'no-store';

async function getJson<T>(path: string, opts: FetchOpts = { revalidate: 600 }): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
  try {
    const res = await fetch(`${apiBase}${path}`, {
      ...(opts === 'no-store' ? { cache: 'no-store' as const } : { next: opts }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Flat list of active categories (parents first, then their children). */
export async function getCategories(): Promise<CatalogCategory[]> {
  const r = await getJson<{ items: CatalogCategory[] }>('/public/categories');
  if (!r.ok || !Array.isArray(r.data.items)) return [];
  const flat: CatalogCategory[] = [];
  const walk = (list: CatalogCategory[]) => list.forEach((c) => { flat.push(c); if (c.children?.length) walk(c.children); });
  walk(r.data.items);
  return flat;
}

export async function getStores(): Promise<StoreRef[]> {
  const r = await getJson<{ items: StoreRef[] }>('/public/stores');
  return r.ok && Array.isArray(r.data.items) ? r.data.items : [];
}

export async function getProducts(query: string): Promise<{ list: ProductList; failed: boolean }> {
  const r = await getJson<ProductList>(`/public/products${query ? `?${query}` : ''}`, 'no-store');
  if (!r.ok) return { list: EMPTY_LIST, failed: true };
  return { list: { ...EMPTY_LIST, ...r.data, facets: { ...EMPTY_LIST.facets, ...r.data.facets } }, failed: false };
}

/** `null` = not found (404); `undefined` = API unreachable. */
export async function getProduct(slug: string): Promise<ProductPageData | null | undefined> {
  const r = await getJson<ProductPageData>(`/public/products/${encodeURIComponent(slug)}`, { revalidate: 1800 });
  if (r.ok) return r.data;
  return r.status === 404 ? null : undefined;
}

export async function getPriceHistory(slug: string): Promise<PriceHistory | null> {
  const r = await getJson<PriceHistory>(`/public/products/${encodeURIComponent(slug)}/price-history`, { revalidate: 1800 });
  return r.ok && Array.isArray(r.data.points) ? r.data : null;
}

export interface ArticleItem {
  _id: string;
  title: string;
  slug: string;
  cover?: string;
  excerpt?: string;
  body?: string;
  author?: { name?: string; bio?: string; credentials?: string };
  reviewedBy?: string;
  sources?: { title?: string; url: string }[];
  seo?: { title?: string; description?: string };
  publishedAt?: string;
  updatedAt?: string;
}

export async function getArticles(page: number): Promise<{ items: ArticleItem[]; page: number; totalPages: number } | null> {
  const r = await getJson<{ items: ArticleItem[]; page: number; totalPages: number }>(`/public/articles?page=${page}`, { revalidate: 600 });
  return r.ok && Array.isArray(r.data.items) ? r.data : null;
}

/** `null` = not found; `undefined` = API unreachable. */
export async function getArticle(slug: string): Promise<{ article: ArticleItem; products: ProductCardData[] } | null | undefined> {
  const r = await getJson<{ article: ArticleItem; products: ProductCardData[] }>(`/public/articles/${encodeURIComponent(slug)}`, { revalidate: 1800 });
  if (r.ok) return r.data;
  return r.status === 404 ? null : undefined;
}

/** Product cards for slugs (max 4 per request). Missing/unpublished slugs are simply absent. */
export async function getCardsBySlugs(slugs: string[]): Promise<ProductCardData[]> {
  const unique = [...new Set(slugs)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 4) chunks.push(unique.slice(i, i + 4));
  const parts = await Promise.all(chunks.map((c) => getJson<{ items: ProductCardData[] }>(`/public/compare?ids=${encodeURIComponent(c.join(','))}`, { revalidate: 1800 })));
  return parts.flatMap((r) => (r.ok && Array.isArray(r.data.items) ? r.data.items : []));
}

// ---- v2 price history (FR-36, FR-37): per-store step series to today, ranges, badges ----
export type PriceRange = '1m' | '3m' | '6m' | 'all';

export interface PricePoint {
  offerId: string;
  storeId: string | null;
  price: number;
  inStock: boolean;
  at: string;
  /** The offer's current state, appended so the line runs to today. */
  now?: boolean;
}

export interface PriceHistoryRange {
  range: PriceRange;
  ranges: PriceRange[];
  since: string | null;
  daysTracked: number;
  showChart: boolean;
  points: PricePoint[];
  stores: { id: string; name: string }[];
  min: number | null;
  avg: number | null;
  current: number | null;
  lowest90d: boolean;
  belowAvg30dPct: number | null;
  belowAvg30dAmount: number | null;
}

export interface PriceHistoryAll {
  defaultRange: PriceRange;
  byRange: Partial<Record<PriceRange, PriceHistoryRange>>;
}

async function getPriceHistoryRange(slug: string, range?: PriceRange): Promise<PriceHistoryRange | null> {
  const q = range ? `?range=${range}` : '';
  const r = await getJson<PriceHistoryRange>(`/public/products/${encodeURIComponent(slug)}/price-history${q}`, { revalidate: 1800 });
  return r.ok && Array.isArray(r.data.points) && Array.isArray(r.data.ranges) ? r.data : null;
}

/** Every range the history can fill, fetched on the server so the range switch works without JS (and keeps ISR). */
export async function getPriceHistoryAll(slug: string): Promise<PriceHistoryAll | null> {
  const first = await getPriceHistoryRange(slug);
  if (!first) return null;
  const byRange: PriceHistoryAll['byRange'] = { [first.range]: first };
  const rest = await Promise.all(first.ranges.filter((r) => r !== first.range).map((r) => getPriceHistoryRange(slug, r)));
  for (const h of rest) if (h) byRange[h.range] = h;
  return { defaultRange: first.range, byRange };
}

// ---- Category tree (v2, design W8): /categories/:slug ----
export interface CategoryRef { name: string; slug: string; tier: 1 | 2 }

export interface CategoryChild {
  name: string;
  slug: string;
  icon?: string | null;
  productCount: number;
  minPrice: number | null;
  topPick: ProductCardData | null;
}

export interface CategoryDetail {
  category: CatalogCategory & { kind: 'group' | 'type'; tier: 1 | 2; parent: CategoryRef | null; productCount?: number; minPrice?: number | null };
  children: CategoryChild[];
  topProducts: ProductCardData[];
  guides: Pick<ArticleItem, '_id' | 'title' | 'slug' | 'excerpt' | 'cover' | 'publishedAt' | 'updatedAt'>[];
  picks: { key: string; label?: string; rank?: string }[];
}

/** `null` = not found or hidden (404); `undefined` = API unreachable. */
export async function getCategory(slug: string): Promise<CategoryDetail | null | undefined> {
  const r = await getJson<CategoryDetail>(`/public/categories/${encodeURIComponent(slug)}`, { revalidate: 600 });
  if (r.ok && r.data?.category) return r.data;
  return r.ok || r.status === 404 ? null : undefined;
}

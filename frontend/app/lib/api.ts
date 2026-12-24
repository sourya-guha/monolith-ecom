const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

type Primitive = string | number | boolean | null | undefined;

interface ApiEnvelope<T = unknown> {
  success?: boolean;
  data?: T;
  message?: string;
  error?: string;
  [key: string]: unknown;
}

type ApiOptions = RequestInit & {
  unwrapKey?: string;
  rawResponse?: boolean;
};

export interface AuthUser {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  role: 'admin';
}

export interface AuthPayload {
  token: string;
  user: AuthUser;
}

export interface ProductListParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
}

export interface PaginatedProductsResponse<T = unknown> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class AppApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AppApiError';
    this.status = status;
  }
}

async function parseResponsePayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (isJson) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  try {
    const text = await response.text();
    return text || null;
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractErrorMessage(payload: unknown, fallback: string) {
  if (!isPlainObject(payload)) return fallback;

  const message = payload.message;
  const error = payload.error;

  if (typeof message === 'string' && message.trim()) return message;
  if (typeof error === 'string' && error.trim()) return error;

  return fallback;
}

function unwrapPayload<T>(payload: unknown, unwrapKey?: string): T {
  if (!isPlainObject(payload)) {
    return payload as T;
  }

  const envelope = payload as ApiEnvelope<T>;

  if (unwrapKey && unwrapKey in envelope) {
    return envelope[unwrapKey] as T;
  }

  if ('data' in envelope) {
    return envelope.data as T;
  }

  return payload as T;
}

function buildHeaders(options: RequestInit) {
  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  return headers;
}

async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<T> {
  const { unwrapKey, rawResponse, ...requestOptions } = options;
  const url = `${API_BASE_URL}${endpoint}`;

  try {
    const response = await fetch(url, {
      ...requestOptions,
      headers: buildHeaders(requestOptions),
    });

    const payload = await parseResponsePayload(response);

    if (!response.ok) {
      throw new AppApiError(
        extractErrorMessage(
          payload,
          `API request to ${endpoint} failed (${response.status} ${response.statusText || 'error'})`
        ),
        response.status
      );
    }

    if (isPlainObject(payload) && payload.success === false) {
      throw new AppApiError(extractErrorMessage(payload, `Request to ${endpoint} failed`), response.status);
    }

    if (rawResponse) {
      return (payload ?? null) as T;
    }

    return unwrapPayload<T>(payload, unwrapKey);
  } catch (error) {
    if (error instanceof AppApiError) {
      throw error;
    }

    throw new AppApiError(`Unable to reach the backend for ${endpoint}. Check that the API server is running.`);
  }
}

export function normalizeUser<T extends Partial<AuthUser>>(user: T | null | undefined) {
  if (!user) return null;

  const fullName = typeof user.name === 'string' ? user.name.trim() : '';
  const [firstName = '', ...rest] = fullName.split(/\s+/).filter(Boolean);
  const lastName = rest.join(' ');

  return {
    ...user,
    id: user.id || user._id || '',
    name: fullName,
    firstName,
    lastName,
  };
}

function toSearchParams(params?: Record<string, Primitive>) {
  if (!params) return '';

  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }

  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<AuthPayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
};

// ---- Admin types (shapes mirror backend/controllers/admin/*) ----
export interface SpecField {
  key: string;
  label: string;
  type: 'number' | 'bool' | 'enum' | 'text';
  unit?: string;
  enumValues?: string[];
  filterable?: boolean;
  compareBetter?: 'high' | 'low';
}
export interface ScoreConfig {
  key: string;
  label: string;
  weight?: number;
  source: 'manual' | 'computed';
  specKey?: string;
}
export interface AdminCategory {
  _id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  specFields?: SpecField[];
  scoreConfig?: ScoreConfig[];
  valueMetric?: { key: string | null; label?: string };
  goals?: string[];
  active?: boolean;
}
export interface SupplementInfo {
  servingSizeG?: number;
  servingsPerPack?: number;
  proteinPerServingG?: number;
  fssaiLicense?: string;
  labTested?: boolean;
}
export interface AdminProduct {
  _id: string;
  title: string;
  slug: string;
  brand?: string;
  categoryId: string;
  images?: string[];
  summary?: string;
  description?: string;
  specs?: Record<string, string | number | boolean | null>;
  goals?: string[];
  tags?: string[];
  scores?: Record<string, number>;
  sanaviaScore?: number;
  pros?: string[];
  cons?: string[];
  whoFor?: string;
  supplement?: SupplementInfo;
  certifications?: string[];
  lowestPrice?: number;
  offerCount?: number;
  status: 'draft' | 'published';
  updatedAt?: string;
}
export interface AdminStoreRef {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
}
export interface AdminOffer {
  _id: string;
  productId: string;
  storeId: AdminStoreRef | string;
  storeUrl: string;
  affiliateUrl?: string;
  affiliated: boolean;
  price: number;
  mrp?: number;
  inStock: boolean;
  status: 'active' | 'inactive' | 'stale';
  goUrl: string;
}
export interface ClaimWarning {
  field: string;
  words: string[];
}
export interface Paged<T> {
  items: T[];
  page: number;
  total: number;
  totalPages: number;
}
export interface LinkPreview {
  normalisedUrl: string;
  store: { id: string; name: string; slug: string; logo?: string; linkable: boolean; accessStatus: string } | null;
  trackingUrl: string | null;
  affiliated: boolean;
  matchedProducts: { id: string; title: string; slug: string; brand?: string; image: string | null; status: string; overlap: number }[];
  error?: string;
}
export interface OfferSavePayload {
  url: string;
  price: number;
  mrp?: number | null;
  inStock: boolean;
  productId?: string;
  product?: { title: string; brand?: string; categoryId: string; image?: string };
  publish?: boolean;
}
export interface OfferSaveResult {
  offer: AdminOffer;
  created: boolean;
  productCreated: boolean;
  product: { id: string; slug: string; status: string; lowestPrice: number | null };
  live: boolean;
  warning?: string;
}

export interface AdminStore {
  _id: string;
  name: string;
  slug: string;
  domain: string;
  logo?: string;
  active: boolean;
  linkable: boolean;
  notes?: string;
  cuelinks?: {
    campaignId?: number;
    accessStatus?: string;
    payout?: number;
    payoutType?: string;
    cookieDuration?: number;
    epc7d?: number;
    epc90d?: number;
  };
}

export interface ImportRowError { field: string; message: string }
export interface ImportPreviewRow {
  row: number;
  ok: boolean;
  errors: ImportRowError[];
  title: string;
  slug: string;
  category: string;
  store: string | null;
  linkable: boolean | null;
  price: number | null;
  productExists: boolean;
}
export interface ImportPreview { total: number; valid: number; invalid: number; rows: ImportPreviewRow[] }
export interface ImportCommitResult {
  summary: { total: number; productsCreated: number; offersCreated: number; offersUpdated: number; inactive: number; skipped: number; failed: number };
  results: { row: number; status: 'created' | 'updated' | 'skipped' | 'failed'; slug?: string; offerStatus?: string; message?: string; warning?: string; errors?: ImportRowError[] }[];
}

export interface AdminArticle {
  _id: string;
  title: string;
  slug: string;
  body?: string;
  cover?: string;
  excerpt?: string;
  author?: { name?: string; bio?: string; credentials?: string };
  reviewedBy?: string;
  tags?: string[];
  sources?: { title?: string; url: string }[];
  seo?: { title?: string; description?: string };
  status: 'draft' | 'published';
  publishedAt?: string;
  updatedAt?: string;
}

const json = (body: unknown) => JSON.stringify(body);
const raw = { rawResponse: true } as const;

export interface AnalyticsSummary {
  range: { from: string; to: string };
  totals: { clicks: number; conversions: number; commission: number; conversionRate: number; epc: number };
  commissionByStatus: Record<string, { count: number; commission: number }>;
  clicksByDay: { date: string; clicks: number }[];
  byStore: { storeId: string | null; name: string; slug: string | null; clicks: number; conversions: number; commission: number; saleAmount: number; conversionRate: number; epc: number }[];
  topProducts: { productId: string; title: string; slug: string | null; clicks: number }[];
}

export const adminApi = {
  getAnalyticsSummary: (from: string, to: string) =>
    apiRequest<AnalyticsSummary>(`/admin/analytics/summary${toSearchParams({ from, to })}`, raw),

  // Legacy helper used by the old dashboard page; returns the product array.
  getProducts: () => apiRequest('/admin/products', { unwrapKey: 'items' }),
  deleteProduct: (id: string) => apiRequest(`/admin/products/${id}`, { method: 'DELETE', ...raw }),

  listProducts: (params: { page?: number; limit?: number; q?: string; categoryId?: string; status?: string }) =>
    apiRequest<Paged<AdminProduct>>(`/admin/products${toSearchParams(params as Record<string, Primitive>)}`, raw),
  getProduct: (id: string) =>
    apiRequest<{ product: AdminProduct; offers: AdminOffer[]; claimWarnings: ClaimWarning[] }>(`/admin/products/${id}`, raw),
  createProduct: (body: Partial<AdminProduct>) =>
    apiRequest<{ product: AdminProduct; claimWarnings: ClaimWarning[] }>('/admin/products', { method: 'POST', body: json(body), ...raw }),
  updateProduct: (id: string, body: Partial<AdminProduct>) =>
    apiRequest<{ product: AdminProduct; claimWarnings: ClaimWarning[] }>(`/admin/products/${id}`, { method: 'PATCH', body: json(body), ...raw }),

  listCategories: () => apiRequest<{ items: AdminCategory[] }>('/admin/categories', raw),

  listStores: (params: { page?: number; limit?: number; q?: string; status?: string }) =>
    apiRequest<Paged<AdminStore>>(`/admin/stores${toSearchParams(params as Record<string, Primitive>)}`, raw),
  updateStore: (id: string, body: Partial<Pick<AdminStore, 'active' | 'logo' | 'notes' | 'name'>>) =>
    apiRequest<{ store: AdminStore }>(`/admin/stores/${id}`, { method: 'PATCH', body: json(body), ...raw }),
  syncStores: () =>
    apiRequest<{ success: boolean; summary: Record<string, number> }>('/admin/stores/sync', { method: 'POST', ...raw }),

  listArticles: (params: { page?: number; status?: string }) =>
    apiRequest<Paged<AdminArticle>>(`/admin/articles${toSearchParams(params as Record<string, Primitive>)}`, raw),
  getArticle: (id: string) =>
    apiRequest<{ article: AdminArticle; claimWarnings: ClaimWarning[] }>(`/admin/articles/${id}`, raw),
  createArticle: (body: Partial<AdminArticle>) =>
    apiRequest<{ article: AdminArticle; claimWarnings: ClaimWarning[] }>('/admin/articles', { method: 'POST', body: json(body), ...raw }),
  updateArticle: (id: string, body: Partial<AdminArticle>) =>
    apiRequest<{ article: AdminArticle; claimWarnings: ClaimWarning[] }>(`/admin/articles/${id}`, { method: 'PATCH', body: json(body), ...raw }),
  deleteArticle: (id: string) => apiRequest<{ success: boolean }>(`/admin/articles/${id}`, { method: 'DELETE', ...raw }),

  importPreview: (csv: string) =>
    apiRequest<ImportPreview>('/admin/import/preview', { method: 'POST', body: json({ csv }), ...raw }),
  importCommit: (csv: string) =>
    apiRequest<ImportCommitResult>('/admin/import/commit', { method: 'POST', body: json({ csv }), ...raw }),

  previewLink: (url: string) =>
    apiRequest<LinkPreview>('/admin/links/preview', { method: 'POST', body: json({ url }), ...raw }),
  saveOffer: (body: OfferSavePayload) =>
    apiRequest<OfferSaveResult>('/admin/offers', { method: 'POST', body: json(body), ...raw }),
  deleteOffer: (id: string) => apiRequest<{ success: boolean }>(`/admin/offers/${id}`, { method: 'DELETE', ...raw }),
};

// Public product reads; the backend route is rebuilt in T3.4.
export const productApi = {
  getAll: (params?: ProductListParams) =>
    apiRequest<PaginatedProductsResponse>(`/products${toSearchParams(params as Record<string, Primitive>)}`, {
      rawResponse: true,
    }),
};

export { toSearchParams };

// ---- v2 price tracking admin (FR-32, FR-35) ----
export interface JobRunSummary {
  stores: number; storesFailed: number; offersChecked: number; priceChanges: number; stockChanges: number;
  anomalies: number; missing: number; gone: number; reactivated: number; dbSizeMB: number | null; ms: number;
}
export interface JobRun {
  _id: string;
  job: string;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | 'ok' | 'partial' | 'failed';
  trigger: 'cron' | 'admin' | 'script';
  summary?: JobRunSummary;
  errorLog?: { scope: string; message: string }[];
}
export interface DbSize { dataMB: number; indexMB: number; totalMB: number; limitMB: number }
export interface PriceAnomaly {
  offerId: string;
  storeUrl: string;
  price: number;
  mrp?: number;
  inStock: boolean;
  status: string;
  pendingPrice: { price: number; mrp?: number; inStock?: boolean; seenAt: string };
  changePct: number | null;
  product: { id: string; title: string; slug: string } | null;
  store: { id: string; name: string; domain: string } | null;
}

export const priceAdminApi = {
  listRuns: (job: string, limit = 30) =>
    apiRequest<{ runs: JobRun[] }>(`/admin/jobs/${encodeURIComponent(job)}/runs${toSearchParams({ limit })}`, raw),
  runNow: (job: string) =>
    apiRequest<{ runId: string }>(`/admin/jobs/${encodeURIComponent(job)}/run`, { method: 'POST', ...raw }),
  dbSize: () => apiRequest<DbSize>('/admin/system/db-size', raw),
  listAnomalies: () => apiRequest<{ items: PriceAnomaly[] }>('/admin/price-anomalies', raw),
  resolveAnomaly: (offerId: string, action: 'approve' | 'reject') =>
    apiRequest<{ offer: unknown }>(`/admin/price-anomalies/${offerId}`, { method: 'POST', body: json({ action }), ...raw }),
};

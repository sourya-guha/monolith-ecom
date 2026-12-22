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

export const adminApi = {
  getProducts: () => apiRequest('/admin/products', { unwrapKey: 'products' }),
  deleteProduct: (id: string) =>
    apiRequest(`/admin/products/${id}`, {
      method: 'DELETE',
      rawResponse: true,
    }),
};

// Public product reads; the backend route is rebuilt in T3.4.
export const productApi = {
  getAll: (params?: ProductListParams) =>
    apiRequest<PaginatedProductsResponse>(`/products${toSearchParams(params as Record<string, Primitive>)}`, {
      rawResponse: true,
    }),
};

export { toSearchParams };

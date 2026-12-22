const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

/** Backend origin, i.e. NEXT_PUBLIC_API_URL without the trailing /api. */
export const backendOrigin = API_URL.replace(/\/+$/, '').replace(/\/api$/, '');

export const apiBase = API_URL.replace(/\/+$/, '');

/** Redirect URL for an offer. Accepts an offer id or an API `goUrl` path (`/go/<id>`). */
export function goUrl(offerIdOrPath: string): string {
  const id = offerIdOrPath.replace(/^\/?go\//, '');
  return `${backendOrigin}/go/${id}`;
}

export const SPONSORED_REL = 'sponsored nofollow noopener';

/** Public site origin, no trailing slash. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://sanavia.in').replace(/\/+$/, '');
export const SITE_NAME = 'Sanavia';

/** Absolute URL for a path (or pass-through for an absolute URL). */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

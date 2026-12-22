'use client';

import { useCallback, useSyncExternalStore } from 'react';

export const WISHLIST_KEY = 'sanavia:wishlist';
export const COMPARE_KEY = 'sanavia:compare';
export const COMPARE_MAX = 4;

const EMPTY: string[] = [];
const cache = new Map<string, { raw: string | null; value: string[] }>();
const listeners = new Set<() => void>();

function read(key: string): string[] {
  if (typeof window === 'undefined') return EMPTY;
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(key); } catch { return EMPTY; }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  let value: string[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) value = parsed.filter((x) => typeof x === 'string');
  } catch { /* ignore corrupt data */ }
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: string[]) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (!e.key || e.key.startsWith('sanavia:')) cb(); };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

function useList(key: string, max: number) {
  const items = useSyncExternalStore(subscribe, () => read(key), () => EMPTY);
  const has = useCallback((slug: string) => items.includes(slug), [items]);
  const add = useCallback((slug: string) => {
    const cur = read(key);
    if (cur.includes(slug) || cur.length >= max) return false;
    write(key, [...cur, slug]);
    return true;
  }, [key, max]);
  const remove = useCallback((slug: string) => write(key, read(key).filter((s) => s !== slug)), [key]);
  const toggle = useCallback((slug: string) => {
    if (read(key).includes(slug)) { remove(slug); return true; }
    return add(slug);
  }, [key, add, remove]);
  const clear = useCallback(() => write(key, []), [key]);
  return { items, count: items.length, has, add, remove, toggle, clear };
}

/** Saved product slugs. SSR-safe (empty on the server), synced across tabs. */
export function useWishlist() {
  return useList(WISHLIST_KEY, Infinity);
}

/** Compare list, max 4 slugs. `toggle` returns false when the list is full. */
export function useCompare() {
  return { ...useList(COMPARE_KEY, COMPARE_MAX), max: COMPARE_MAX };
}

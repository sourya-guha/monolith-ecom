'use client';

import { useEffect, useState } from 'react';
import type { SpecField } from './api';
import { apiBase } from './links';
import type { ProductCardData } from './types';

export interface CompareItem extends ProductCardData {
  specs: Record<string, string | number | boolean | null>;
  scores: Record<string, number>;
  specFields: SpecField[];
}

/** Fetches products by slug via /public/compare (max 4 per request, so chunked). Keeps the given order. */
export function useProductsBySlugs(slugs: string[]) {
  const key = slugs.join(',');
  const [state, setState] = useState<{ key: string; items: CompareItem[]; failed: boolean } | null>(null);

  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    const list = key.split(',');
    const chunks: string[][] = [];
    for (let i = 0; i < list.length; i += 4) chunks.push(list.slice(i, i + 4));
    Promise.all(chunks.map(async (c) => {
      const res = await fetch(`${apiBase}/public/compare?ids=${encodeURIComponent(c.join(','))}`, { signal: ctrl.signal });
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()) as { items: CompareItem[] }).items;
    }))
      .then((parts) => {
        const all = parts.flat();
        const items = list.map((s) => all.find((p) => p.slug === s)).filter((p): p is CompareItem => !!p);
        setState({ key, items, failed: false });
      })
      .catch((e) => { if (!ctrl.signal.aborted) setState({ key, items: [], failed: true }); void e; });
    return () => ctrl.abort();
  }, [key]);

  const loading = key !== '' && state?.key !== key;
  const items = key && state?.key === key ? state.items.filter((p) => slugs.includes(p.slug)) : [];
  return { items, loading, failed: key !== '' && state?.key === key && state.failed };
}

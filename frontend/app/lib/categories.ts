import { apiBase } from './links';

export interface NavCategory {
  name: string;
  slug: string;
}

export const FALLBACK_CATEGORIES: NavCategory[] = [
  { name: 'Protein Powder', slug: 'protein' },
  { name: 'Multivitamin', slug: 'multivitamin' },
  { name: 'Omega-3 / Fish Oil', slug: 'omega-3' },
  { name: 'BP Monitor', slug: 'bp-monitor' },
  { name: 'Pulse Oximeter', slug: 'pulse-oximeter' },
  { name: 'Glucometer', slug: 'glucometer' },
  { name: 'Smartwatch', slug: 'smartwatch' },
];

/** Server-side; never throws, so the build works without the API. */
export async function getNavCategories(): Promise<NavCategory[]> {
  try {
    const res = await fetch(`${apiBase}/public/categories`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return FALLBACK_CATEGORIES;
    const json = await res.json();
    const items: NavCategory[] = (json.items || []).map((c: NavCategory) => ({ name: c.name, slug: c.slug }));
    return items.length ? items : FALLBACK_CATEGORIES;
  } catch {
    return FALLBACK_CATEGORIES;
  }
}

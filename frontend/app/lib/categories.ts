import { apiBase } from './links';

export interface NavCategory {
  name: string;
  slug: string;
  productCount?: number;
  minPrice?: number | null;
}

export interface NavGroup extends NavCategory {
  tier: 1 | 2;
  icon?: string | null;
  types: NavCategory[];
}

/** Visible groups (FR-42, FR-43) plus visible types without a group (database not seeded with the tree yet). */
export interface NavTree {
  groups: NavGroup[];
  ungrouped: NavCategory[];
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

/** Used when the API is unreachable (e.g. at build time): the v1 types, which always exist, as a flat list. */
export const FALLBACK_TREE: NavTree = { groups: [], ungrouped: FALLBACK_CATEGORIES };

/** Max types per group in the desktop menu (FR-43). */
export const MENU_TYPES_PER_GROUP = 5;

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

/** Server-side category tree for the header, footer and homepage (revalidate 1 h). Never throws. */
export async function getNavTree(): Promise<NavTree> {
  try {
    const res = await fetch(`${apiBase}/public/categories/tree`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return FALLBACK_TREE;
    const json = (await res.json()) as Partial<NavTree>;
    const groups = Array.isArray(json.groups) ? json.groups.filter((g) => g.types?.length) : [];
    const ungrouped = Array.isArray(json.ungrouped) ? json.ungrouped : [];
    return groups.length || ungrouped.length ? { groups, ungrouped } : FALLBACK_TREE;
  } catch {
    return FALLBACK_TREE;
  }
}

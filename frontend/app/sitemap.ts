import type { MetadataRoute } from 'next';
import { apiBase } from './lib/links';
import { absoluteUrl } from './lib/site';

export const revalidate = 3600;

type Entry = { slug: string; updatedAt?: string };
type SitemapData = { products: Entry[]; categories: Entry[]; articles: Entry[] };

const STATIC_PAGES: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' }[] = [
  { path: '/', priority: 1, changeFrequency: 'daily' },
  { path: '/products', priority: 0.9, changeFrequency: 'daily' },
  { path: '/blog', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.3, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.3, changeFrequency: 'monthly' },
  { path: '/editorial-policy', priority: 0.4, changeFrequency: 'monthly' },
  { path: '/disclosure', priority: 0.3, changeFrequency: 'monthly' },
  { path: '/privacy', priority: 0.2, changeFrequency: 'monthly' },
  { path: '/terms', priority: 0.2, changeFrequency: 'monthly' },
];

// Never fail the build or the request: without the API we still publish the static pages.
async function getSitemapData(): Promise<SitemapData | null> {
  try {
    const res = await fetch(`${apiBase}/public/sitemap-data`, {
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return (await res.json()) as SitemapData;
  } catch {
    return null;
  }
}

const toDate = (d?: string) => (d ? new Date(d) : undefined);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = STATIC_PAGES.map((p) => ({
    url: absoluteUrl(p.path),
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));

  const data = await getSitemapData();
  if (!data) return entries;

  for (const c of data.categories ?? []) {
    entries.push({ url: absoluteUrl(`/c/${c.slug}`), lastModified: toDate(c.updatedAt), changeFrequency: 'daily', priority: 0.8 });
  }
  for (const p of data.products ?? []) {
    entries.push({ url: absoluteUrl(`/p/${p.slug}`), lastModified: toDate(p.updatedAt), changeFrequency: 'daily', priority: 0.7 });
  }
  for (const a of data.articles ?? []) {
    entries.push({ url: absoluteUrl(`/blog/${a.slug}`), lastModified: toDate(a.updatedAt), changeFrequency: 'weekly', priority: 0.6 });
  }
  return entries;
}

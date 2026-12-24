import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategories, getCategory, type CategoryDetail } from '../../lib/catalog';
import { normalizeParams } from '../../lib/finder';
import GroupPage from './GroupPage';
import TypePage from './TypePage';

// Rendered per request: the finder reads the filters from searchParams and fetches live results
// (no-store). The category itself is cached by its fetch (see lib/catalog.ts).
// Do NOT add generateStaticParams here: it makes Next treat the page as static, and the
// searchParams / no-store reads then fail at runtime with DYNAMIC_SERVER_USAGE (HTTP 500).
export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// `kind==='group'` → GroupPage, else TypePage (design W8). Hidden or inactive → 404.
// If the category endpoint is missing or unreachable (older backend), fall back to the flat
// category list, which also leaves hidden categories out, and render a type page.
async function loadCategory(slug: string): Promise<CategoryDetail | null> {
  const detail = await getCategory(slug);
  if (detail) return detail;
  const c = (await getCategories()).find((x) => x.slug === slug);
  if (!c) return null;
  return { category: { ...c, kind: 'type', tier: 1, parent: null }, children: [], topProducts: [], guides: [], picks: [] };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const detail = await loadCategory(slug);
  if (!detail) return { title: 'Category' };
  const { category } = detail;
  const isGroup = category.kind === 'group';
  const title = category.seo?.title || (isGroup ? `${category.name}: compare products in India` : `Best ${category.name} in India`);
  const description = category.seo?.description
    || `Compare ${category.name.toLowerCase()} by Sanavia Score, value and the lowest price across trusted Indian stores.`;
  return {
    title,
    description,
    alternates: { canonical: `/c/${category.slug}` },
    // Tier 2 sections stay on the site but out of search (FR-46).
    ...(category.tier === 2 ? { robots: { index: false, follow: true } } : {}),
    openGraph: { type: 'website', title, description, url: `/c/${category.slug}` },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function CategoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  const detail = await loadCategory(slug);
  if (!detail) notFound();
  if (detail.category.kind === 'group') return <GroupPage detail={detail} />;
  const finderParams = { ...normalizeParams(await searchParams), category: detail.category.slug };
  return <TypePage detail={detail} finderParams={finderParams} />;
}

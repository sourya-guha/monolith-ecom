import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';
import FinderView from '../components/finder/FinderView';
import { getCategories } from '../lib/catalog';
import { GOAL_OPTIONS, finderHref, normalizeParams } from '../lib/finder';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function describe(sp: SearchParams) {
  const params = normalizeParams(await sp);
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === params.category);
  const goal = GOAL_OPTIONS.find((g) => g.slug === params.goal);
  const subject = category?.name || 'health & wellbeing products';
  const heading = goal ? `${goal.label}: best ${category ? category.name.toLowerCase() : 'products'}` : `Best ${subject}`;
  return { params, categories, category, goal, heading };
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { params, category, goal, heading } = await describe(searchParams);
  // Canonical: a category-only view lives at /c/<slug>; category+goal keeps the finder URL.
  const canonicalParams: Record<string, string> = {};
  if (category) canonicalParams.category = category.slug;
  if (goal) canonicalParams.goal = goal.slug;
  const canonical = category && !goal ? `/c/${category.slug}` : finderHref(canonicalParams);
  // Index only category / goal / maxPrice views; anything else is noindex.
  const INDEXABLE = new Set(['category', 'goal', 'maxPrice']);
  const noindex = Object.keys(params).some((k) => !INDEXABLE.has(k));
  const title = params.q ? `Search: ${params.q}` : `${heading} in India`;
  const description = `Compare ${category ? category.name.toLowerCase() : 'health and wellbeing products'}${goal ? ` for ${goal.label.toLowerCase()}` : ''} by Sanavia Score, value and the lowest price across trusted Indian stores.`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: 'website', title, description, url: canonical },
    twitter: { card: 'summary_large_image', title, description },
    robots: noindex ? { index: false, follow: true } : undefined,
  };
}

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const { params, categories, category, heading } = await describe(searchParams);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={category ? [{ label: 'Products', href: '/products' }, { label: category.name }] : [{ label: 'Products' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">
        {params.q ? `Results for “${params.q}”` : heading}
      </h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Ranked by Sanavia Score. Filter by your goal, budget and the specs that matter, then compare prices across stores.
      </p>
      <div className="mt-8">
        <FinderView params={params} categories={categories} />
      </div>
    </div>
  );
}

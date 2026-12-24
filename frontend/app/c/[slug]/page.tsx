import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import Breadcrumbs from '../../components/Breadcrumbs';
import FinderView from '../../components/finder/FinderView';
import { getCategories } from '../../lib/catalog';
import { normalizeParams } from '../../lib/finder';
import { Markdown } from '../../lib/markdown';
import JsonLd from '../../components/JsonLd';
import { breadcrumbLd, faqLd } from '../../lib/seo';

// Rendered per request: the finder reads the filters from searchParams and fetches live results
// (no-store). The category list itself is cached by its fetch (see lib/catalog.ts).
// Do NOT add generateStaticParams here: it makes Next treat the page as static, and the
// searchParams / no-store reads then fail at runtime with DYNAMIC_SERVER_USAGE (HTTP 500).
export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function loadCategory(slug: string) {
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === slug);
  return { categories, category };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const { category } = await loadCategory(slug);
  if (!category) return { title: 'Category' };
  const title = category.seo?.title || `Best ${category.name} in India`;
  const description = category.seo?.description
    || `Compare ${category.name.toLowerCase()} by Sanavia Score, value and the lowest price across trusted Indian stores.`;
  return {
    title,
    description,
    alternates: { canonical: `/c/${category.slug}` },
    openGraph: { type: 'website', title, description, url: `/c/${category.slug}` },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function CategoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  const { categories, category } = await loadCategory(slug);
  if (!category) notFound();
  const finderParams = { ...normalizeParams(await searchParams), category: category.slug };
  const faq = (category.faq || []).filter((f) => f.q && f.a);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <JsonLd data={breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Products', path: '/products' }, { name: category.name, path: `/c/${category.slug}` }])} />
      <JsonLd data={faqLd(faq)} />
      <Breadcrumbs items={[{ label: 'Products', href: '/products' }, { label: category.name }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">
        Best {category.name} in India
      </h1>
      {category.intro && (
        <div className="mt-3 max-w-3xl text-ink-soft"><Markdown source={category.intro} /></div>
      )}
      <div className="mt-8">
        <FinderView params={finderParams} categories={categories} lockCategory basePath={`/c/${category.slug}`} />
      </div>

      {faq.length > 0 && (
        <section aria-labelledby="faq-heading" className="mt-14 max-w-3xl">
          <h2 id="faq-heading" className="font-heading text-2xl font-semibold text-teal-deep">Frequently asked questions</h2>
          <div className="mt-4 space-y-3">
            {faq.map((f, i) => (
              <details key={i} className="group rounded-2xl border border-teal-deep/10 bg-white p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-ink">
                  {f.q}
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="mt-3 text-ink-soft"><Markdown source={f.a} /></div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

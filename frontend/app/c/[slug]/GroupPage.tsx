import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Breadcrumbs from '../../components/Breadcrumbs';
import JsonLd from '../../components/JsonLd';
import ProductCard from '../../components/ProductCard';
import type { CategoryDetail } from '../../lib/catalog';
import { formatINR } from '../../lib/format';
import { Markdown } from '../../lib/markdown';
import { breadcrumbLd, faqLd } from '../../lib/seo';
import Faq from './Faq';
import Tier2Note from './Tier2Note';

const h2 = 'font-heading text-2xl font-semibold text-teal-deep';

/** Group page (FR-44): intro, type cards, top-scored products across the group, its guides and FAQ. */
export default function GroupPage({ detail }: { detail: CategoryDetail }) {
  const { category, children, topProducts, guides } = detail;
  const faq = (category.faq || []).filter((f) => f.q && f.a);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <JsonLd data={breadcrumbLd([{ name: 'Home', path: '/' }, { name: category.name, path: `/c/${category.slug}` }])} />
      <JsonLd data={faqLd(faq)} />
      <Breadcrumbs items={[{ label: category.name }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">{category.name}</h1>
      {category.tier === 2 && <Tier2Note />}
      {category.intro && <div className="mt-3 max-w-3xl text-ink-soft"><Markdown source={category.intro} /></div>}

      <section aria-labelledby="types-h" className="mt-10">
        <h2 id="types-h" className={h2}>Browse by type</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((t) => (
            <li key={t.slug} className="flex flex-col rounded-2xl border border-teal-deep/10 bg-white p-5 shadow-soft">
              <Link href={`/c/${t.slug}`} className="font-heading text-lg font-semibold text-teal-deep hover:underline">{t.name}</Link>
              <p className="mt-1 text-sm text-ink-soft">
                {t.productCount} {t.productCount === 1 ? 'product' : 'products'}
                {t.minPrice != null && <> · from <span className="font-semibold text-ink tabular-nums">{formatINR(t.minPrice)}</span></>}
              </p>
              {t.topPick && (
                <p className="mt-3 text-sm text-ink">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Top pick: </span>
                  <Link href={`/p/${t.topPick.slug}`} className="font-medium hover:underline">{t.topPick.title}</Link>
                  {t.topPick.sanaviaScore != null && <span className="ml-1 text-ink-soft tabular-nums">({t.topPick.sanaviaScore})</span>}
                </p>
              )}
              <Link href={`/c/${t.slug}`} className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-sage hover:underline">
                Compare {t.name.toLowerCase()} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {topProducts.length > 0 && (
        <section aria-labelledby="top-h" className="mt-14">
          <h2 id="top-h" className={h2}>Top-scored in {category.name}</h2>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {topProducts.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}
          </ul>
        </section>
      )}

      {guides.length > 0 && (
        <section aria-labelledby="guides-h" className="mt-14">
          <h2 id="guides-h" className={h2}>Guides</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {guides.map((g) => (
              <li key={g.slug}>
                <Link href={`/blog/${g.slug}`} className="block h-full rounded-2xl border border-teal-deep/10 bg-white p-5 shadow-soft transition-shadow hover:shadow-lift">
                  <span className="font-heading text-lg font-semibold text-teal-deep">{g.title}</span>
                  {g.excerpt && <span className="mt-2 line-clamp-3 block text-sm text-ink-soft">{g.excerpt}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Faq faq={faq} />
    </div>
  );
}

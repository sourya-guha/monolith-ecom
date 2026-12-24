import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import Breadcrumbs from '../../components/Breadcrumbs';
import FinderView from '../../components/finder/FinderView';
import JsonLd from '../../components/JsonLd';
import type { CategoryDetail } from '../../lib/catalog';
import type { FinderParams } from '../../lib/finder';
import { Markdown } from '../../lib/markdown';
import { breadcrumbLd, faqLd } from '../../lib/seo';
import Faq from './Faq';
import Tier2Note from './Tier2Note';

/** A type page keeps its URL and content, plus the Home › Group › Type breadcrumb and a "How to choose" link (FR-45). */
export default function TypePage({ detail, finderParams }: { detail: CategoryDetail; finderParams: FinderParams }) {
  const { category, guides } = detail;
  const faq = (category.faq || []).filter((f) => f.q && f.a);
  const parent = category.parent;
  const trail = parent
    ? { name: parent.name, path: `/c/${parent.slug}` }
    : { name: 'Products', path: '/products' };
  const guide = guides[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <JsonLd data={breadcrumbLd([{ name: 'Home', path: '/' }, trail, { name: category.name, path: `/c/${category.slug}` }])} />
      <JsonLd data={faqLd(faq)} />
      <Breadcrumbs items={[{ label: trail.name, href: trail.path }, { label: category.name }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">
        Best {category.name} in India
      </h1>
      {category.tier === 2 && <Tier2Note />}
      {category.intro && (
        <div className="mt-3 max-w-3xl text-ink-soft"><Markdown source={category.intro} /></div>
      )}
      {guide && (
        <Link
          href={`/blog/${guide.slug}`}
          className="mt-5 inline-flex max-w-3xl items-center gap-3 rounded-2xl border border-teal-deep/10 bg-white px-4 py-3 shadow-soft transition-shadow hover:shadow-lift"
        >
          <BookOpen className="h-5 w-5 shrink-0 text-sage" aria-hidden="true" />
          <span>
            <span className="block text-xs font-semibold uppercase tracking-wide text-ink-soft">How to choose</span>
            <span className="font-medium text-teal-deep">{guide.title}</span>
          </span>
        </Link>
      )}
      <div className="mt-8">
        <FinderView params={finderParams} lockCategory basePath={`/c/${category.slug}`} />
      </div>
      <Faq faq={faq} />
    </div>
  );
}

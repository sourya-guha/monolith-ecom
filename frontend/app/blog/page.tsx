import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import Breadcrumbs from '../components/Breadcrumbs';
import { getArticles } from '../lib/catalog';
import { formatDate, readingMinutes } from '../lib/format';

export const revalidate = 600;

type SearchParams = Promise<{ page?: string }>;

export const metadata: Metadata = {
  title: 'Health & wellbeing guides',
  description: 'Buying guides and explainers on supplements, devices and everyday wellbeing in India.',
  alternates: { canonical: '/blog' },
};

export default async function BlogPage({ searchParams }: { searchParams: SearchParams }) {
  const page = Math.max(1, parseInt((await searchParams).page || '1', 10) || 1);
  const data = await getArticles(page);
  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;
  const href = (p: number) => (p > 1 ? `/blog?page=${p}` : '/blog');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Blog' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Guides</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">Plain-language buying guides, written and reviewed with care.</p>

      {items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-teal-deep/20 bg-white p-10 text-center text-ink-soft">
          {data ? 'No articles yet. Check back soon.' : 'We couldn’t load articles just now. Please try again in a moment.'}
        </div>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => (
            <li key={a.slug}>
              <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-teal-deep/10 bg-white shadow-soft transition-shadow hover:shadow-lift">
                <div className="relative aspect-[16/9] bg-mist">
                  {a.cover && <Image src={a.cover} alt="" fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover" unoptimized />}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <h2 className="text-lg font-semibold leading-snug">
                    <Link href={`/blog/${a.slug}`} className="text-teal-deep hover:underline">{a.title}</Link>
                  </h2>
                  {a.excerpt && <p className="line-clamp-3 text-sm text-ink-soft">{a.excerpt}</p>}
                  <p className="mt-auto pt-2 text-xs text-ink-soft">
                    {[a.author?.name, formatDate(a.publishedAt), a.body ? `${readingMinutes(a.body)} min read` : ''].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-4 text-sm">
          {page > 1 && <Link href={href(page - 1)} rel="prev" className="rounded-full border border-teal-deep/15 px-4 py-2 text-teal-deep hover:bg-mist">Previous</Link>}
          <span className="text-ink-soft">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={href(page + 1)} rel="next" className="rounded-full border border-teal-deep/15 px-4 py-2 text-teal-deep hover:bg-mist">Next</Link>}
        </nav>
      )}
    </div>
  );
}

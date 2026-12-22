import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { BadgeCheck } from 'lucide-react';
import Breadcrumbs from '../../components/Breadcrumbs';
import Disclaimer from '../../components/Disclaimer';
import ProductCard from '../../components/ProductCard';
import { getArticle, getCardsBySlugs } from '../../lib/catalog';
import { formatDate, readingMinutes } from '../../lib/format';
import { Markdown } from '../../lib/markdown';
import JsonLd from '../../components/JsonLd';
import { articleLd, breadcrumbLd } from '../../lib/seo';
import type { ProductCardData } from '../../lib/types';

export const revalidate = 1800;

export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string }>;

const EMBED_LINE = /^\s*\[product:([a-z0-9-]+)\]\s*$/i;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getArticle(slug);
  if (!data) return { title: 'Article' };
  const a = data.article;
  return {
    title: a.seo?.title || a.title,
    description: a.seo?.description || a.excerpt,
    alternates: { canonical: `/blog/${a.slug}` },
    openGraph: { type: 'article', title: a.seo?.title || a.title, description: a.seo?.description || a.excerpt, publishedTime: a.publishedAt, modifiedTime: a.updatedAt, url: `/blog/${a.slug}`, ...(a.cover ? { images: [a.cover] } : {}) },
    twitter: { card: 'summary_large_image', title: a.seo?.title || a.title, description: a.seo?.description || a.excerpt, ...(a.cover ? { images: [a.cover] } : {}) },
  };
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await getArticle(slug);
  if (data === null) notFound();
  // API unreachable: throw so Next keeps serving the last good page.
  if (data === undefined) throw new Error(`Article API unavailable for ${slug}`);
  const { article: a, products } = data;

  // Split the body at lines holding only [product:slug]; those render as compact cards.
  const body = a.body || '';
  const lines = body.split(/\r?\n/);
  const embedSlugs = lines.map((l) => EMBED_LINE.exec(l)?.[1]?.toLowerCase()).filter((s): s is string => !!s);
  const known = new Map<string, ProductCardData>(products.map((p) => [p.slug, p]));
  const missing = embedSlugs.filter((s) => !known.has(s));
  if (missing.length) (await getCardsBySlugs(missing)).forEach((p) => known.set(p.slug, p));

  const segments: ({ md: string } | { product: ProductCardData })[] = [];
  let buf: string[] = [];
  for (const line of lines) {
    const m = EMBED_LINE.exec(line);
    if (m) {
      if (buf.length) segments.push({ md: buf.join('\n') });
      buf = [];
      const p = known.get(m[1].toLowerCase());
      if (p) segments.push({ product: p });
    } else buf.push(line);
  }
  if (buf.length) segments.push({ md: buf.join('\n') });

  const updated = a.updatedAt && a.publishedAt && new Date(a.updatedAt).getTime() - new Date(a.publishedAt).getTime() > 86400000;

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <JsonLd data={articleLd(a)} />
      <JsonLd data={breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name: a.title, path: `/blog/${a.slug}` }])} />
      <Breadcrumbs items={[{ label: 'Blog', href: '/blog' }, { label: a.title }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">{a.title}</h1>
      <p className="mt-3 text-sm text-ink-soft">
        {[a.author?.name && `By ${a.author.name}`, a.publishedAt && `Published ${formatDate(a.publishedAt)}`, updated && `Updated ${formatDate(a.updatedAt)}`, `${readingMinutes(body)} min read`].filter(Boolean).join(' · ')}
      </p>
      {a.reviewedBy && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-score-green">
          <BadgeCheck className="h-4 w-4" aria-hidden="true" /> Medically reviewed by {a.reviewedBy}
        </p>
      )}
      {a.cover && (
        <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-2xl bg-mist">
          <Image src={a.cover} alt="" fill sizes="768px" className="object-cover" unoptimized priority />
        </div>
      )}

      <div className="mt-6 leading-relaxed text-ink">
        {segments.map((s, i) => 'md' in s ? (
          <Markdown key={i} source={s.md} />
        ) : (
          <div key={i} className="not-prose my-6 max-w-sm"><ProductCard product={s.product} /></div>
        ))}
      </div>

      {a.author?.name && (
        <aside aria-label="About the author" className="mt-10 rounded-2xl border border-teal-deep/10 bg-white p-5">
          <p className="font-semibold text-teal-deep">{a.author.name}</p>
          {a.author.credentials && <p className="text-sm text-ink-soft">{a.author.credentials}</p>}
          {a.author.bio && <p className="mt-2 text-sm text-ink">{a.author.bio}</p>}
        </aside>
      )}

      {a.sources && a.sources.length > 0 && (
        <section aria-labelledby="sources-h" className="mt-8">
          <h2 id="sources-h" className="font-heading text-xl font-semibold text-teal-deep">Sources</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            {a.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} rel="nofollow noopener" target="_blank" className="text-teal-deep underline break-words">{s.title || s.url}</a>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mt-6"><Disclaimer variant="general" /></div>

      {products.length > 0 && (
        <section aria-labelledby="related" className="mt-12">
          <h2 id="related" className="font-heading text-2xl font-semibold text-teal-deep">Products in this article</h2>
          <ul className="mt-4 grid gap-5 sm:grid-cols-2">
            {products.map((p) => <li key={p.slug}><ProductCard product={p} /></li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

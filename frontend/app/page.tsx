import Image from 'next/image';
import Link from 'next/link';
import {
  Activity, ArrowRight, Dumbbell, HeartPulse, Moon, Scale, Search, ShieldCheck, Smile, Users, Utensils,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { apiBase } from './lib/links';
import type { ProductCardData } from './lib/types';
import ProductCard from './components/ProductCard';
import { ChipLink, ChipRow } from './components/Chips';
import JsonLd from './components/JsonLd';
import { organizationLd, websiteLd } from './lib/seo';
import { getNavTree } from './lib/categories';
import { formatINR } from './lib/format';

import type { Metadata } from 'next';

export const revalidate = 600;

export const metadata: Metadata = { alternates: { canonical: '/' } };

interface ArticleCard {
  slug: string;
  title: string;
  excerpt?: string;
  cover?: string;
  publishedAt?: string;
}

async function fetchItems<T>(path: string): Promise<T[]> {
  try {
    const res = await fetch(`${apiBase}${path}`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(3000) });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.items) ? json.items : [];
  } catch {
    return [];
  }
}

const GOALS: { slug: string; label: string; desc: string; Icon: ComponentType<{ className?: string }> }[] = [
  { slug: 'heart-bp', label: 'Heart & BP', desc: 'Monitors and heart-friendly supplements.', Icon: HeartPulse },
  { slug: 'fitness-muscle', label: 'Fitness & muscle', desc: 'Protein, weights and trackers.', Icon: Dumbbell },
  { slug: 'sleep', label: 'Better sleep', desc: 'Mattresses, pillows and sleep trackers.', Icon: Moon },
  { slug: 'weight-diet', label: 'Weight & diet', desc: 'Scales and nutrition for your plan.', Icon: Scale },
  { slug: 'stress-mind', label: 'Stress & mind', desc: 'Wearables and tools to unwind.', Icon: Smile },
  { slug: 'back-posture', label: 'Back & posture', desc: 'Support for a comfortable spine.', Icon: Activity },
  { slug: 'daily-nutrition', label: 'Daily nutrition', desc: 'Multivitamins, omega-3 and more.', Icon: Utensils },
  { slug: 'elderly-care', label: 'Elderly care', desc: 'Easy, reliable devices for parents.', Icon: Users },
];

const QUICK = [
  { label: 'Whey protein under ₹2,000', href: '/products?category=protein&maxPrice=2000' },
  { label: 'Clinically validated BP monitors', href: '/products?category=bp-monitor&spec.clinicallyValidated=true' },
  { label: 'Smartwatches with SpO₂', href: '/products?category=smartwatch&spec.spo2=true' },
  { label: 'Omega-3 with 500mg+ EPA/DHA', href: '/products?category=omega-3&spec.epaDhaPerServingMg=min:500' },
];

const BUDGETS = [
  { label: 'Under ₹1,000', v: 1000 },
  { label: 'Under ₹2,000', v: 2000 },
  { label: 'Under ₹5,000', v: 5000 },
  { label: 'Under ₹10,000', v: 10000 },
  { label: 'Under ₹25,000', v: 25000 },
];

export default async function HomePage() {
  const [products, articles, tree] = await Promise.all([
    fetchItems<ProductCardData>('/public/products?sort=score'),
    fetchItems<ArticleCard>('/public/articles'),
    getNavTree(),
  ]);
  // Homepage tiles show the visible Tier 1 groups (FR-47).
  const groupTiles = tree.groups.filter((g) => g.tier !== 2);
  const top = products.slice(0, 8);
  const guides = articles.slice(0, 3);

  return (
    <>
      <JsonLd data={organizationLd()} />
      <JsonLd data={websiteLd()} />
      <section className="bg-mist">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-teal-deep sm:text-5xl">
            Find the right health product for you
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-ink-soft">
            Scored, compared and priced across trusted Indian stores.
          </p>
          <form action="/products" method="get" role="search" className="mx-auto mt-8 flex max-w-xl gap-2">
            <label htmlFor="home-q" className="sr-only">Search products</label>
            <input
              id="home-q"
              name="q"
              type="search"
              placeholder="Try “whey protein” or “BP monitor”"
              className="h-12 min-w-0 flex-1 rounded-xl border border-teal-deep/20 bg-white px-4 text-ink placeholder:text-ink-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-deep"
            />
            <button
              type="submit"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-apricot px-5 font-semibold text-ink shadow-soft hover:brightness-95"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> Search
            </button>
          </form>
        </div>
      </section>

      {groupTiles.length > 0 && (
        <section aria-labelledby="groups-h" className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
          <h2 id="groups-h" className="font-heading text-2xl font-semibold text-teal-deep">Browse categories</h2>
          <ul className="mt-6 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {groupTiles.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/c/${g.slug}`}
                  className="flex h-full flex-col gap-2 rounded-2xl border border-teal-deep/10 bg-white p-5 shadow-soft transition-shadow hover:shadow-lift"
                >
                  <span className="font-semibold text-ink">{g.name}</span>
                  <span className="text-sm text-ink-soft">{g.types.slice(0, 3).map((t) => t.name).join(', ')}{g.types.length > 3 ? ' and more' : ''}</span>
                  <span className="mt-auto text-xs text-ink-soft tabular-nums">
                    {g.productCount ?? 0} products{g.minPrice != null ? ` · from ${formatINR(g.minPrice)}` : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="goals-h" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 id="goals-h" className="font-heading text-2xl font-semibold text-teal-deep">Shop by goal</h2>
        <ul className="mt-6 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {GOALS.map(({ slug, label, desc, Icon }) => (
            <li key={slug}>
              <Link
                href={`/products?goal=${slug}`}
                className="flex h-full flex-col gap-2 rounded-2xl border border-teal-deep/10 bg-white p-5 shadow-soft transition-shadow hover:shadow-lift"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-mist text-teal-deep">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-semibold text-ink">{label}</span>
                <span className="text-sm text-ink-soft">{desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="quick-h" className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <h2 id="quick-h" className="font-heading text-2xl font-semibold text-teal-deep">Popular searches</h2>
        <div className="mt-5">
          <ChipRow>
            {QUICK.map((c) => <ChipLink key={c.href} href={c.href}>{c.label}</ChipLink>)}
          </ChipRow>
        </div>
        <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-ink-soft">Browse by budget</h3>
        <div className="mt-3">
          <ChipRow>
            {BUDGETS.map((b) => <ChipLink key={b.v} href={`/products?maxPrice=${b.v}`}>{b.label}</ChipLink>)}
          </ChipRow>
        </div>
      </section>

      <section aria-labelledby="top-h" className="bg-mist py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <h2 id="top-h" className="font-heading text-2xl font-semibold text-teal-deep">Top-ranked right now</h2>
            <Link href="/products?sort=score" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-deep hover:underline">
              See all <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          {top.length ? (
            <ul className="-mx-4 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" tabIndex={0} aria-label="Top-ranked products">
              {top.map((p) => (
                <li key={p.id} className="w-64 shrink-0 snap-start sm:w-72">
                  <ProductCard product={p} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-2xl border border-dashed border-teal-deep/20 bg-white p-8 text-center text-ink-soft">
              Top-ranked picks are on their way. Meanwhile, <Link href="/products" className="font-semibold text-teal-deep underline">browse every product</Link>.
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="guides-h" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 id="guides-h" className="font-heading text-2xl font-semibold text-teal-deep">Latest guides</h2>
          <Link href="/blog" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-deep hover:underline">
            All guides <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        {guides.length ? (
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {guides.map((a) => (
              <li key={a.slug}>
                <Link href={`/blog/${a.slug}`} className="flex h-full flex-col overflow-hidden rounded-2xl border border-teal-deep/10 bg-white shadow-soft transition-shadow hover:shadow-lift">
                  <div className="relative aspect-[16/9] bg-mist">
                    {a.cover && <Image src={a.cover} alt="" fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover" unoptimized />}
                  </div>
                  <div className="p-5">
                    <h3 className="font-heading text-lg font-semibold text-teal-deep">{a.title}</h3>
                    {a.excerpt && <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{a.excerpt}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 rounded-2xl border border-dashed border-teal-deep/20 p-8 text-center text-ink-soft">
            Guides are coming soon.
          </p>
        )}
      </section>

      <section aria-labelledby="trust-h" className="border-t border-teal-deep/10 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-10 sm:px-6 md:flex-row md:items-start md:gap-8">
          <ShieldCheck className="h-8 w-8 shrink-0 text-teal-deep" aria-hidden="true" />
          <div>
            <h2 id="trust-h" className="font-heading text-xl font-semibold text-teal-deep">How we score</h2>
            <p className="mt-2 max-w-2xl text-ink-soft">
              Every Sanavia score combines spec data, independent validation and value for money — never who pays us.{' '}
              <Link href="/editorial-policy" className="font-semibold text-teal-deep underline">Read how scores work</Link>.
            </p>
            <p className="mt-2 max-w-2xl text-sm text-ink-soft">
              We earn a commission when you buy through some links, at no extra cost to you.{' '}
              <Link href="/disclosure" className="underline">Affiliate disclosure</Link>.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

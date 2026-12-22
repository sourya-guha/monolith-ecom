// JSON-LD builders. No aggregateRating/review: Sanavia has no user reviews.
import { absoluteUrl, SITE_NAME, SITE_URL } from './site';
import type { ArticleItem, CatalogCategory, ProductDetail } from './catalog';
import type { OfferData } from './types';

type Json = Record<string, unknown>;
const CTX = 'https://schema.org';

export function organizationLd(): Json {
  return { '@context': CTX, '@type': 'Organization', name: SITE_NAME, url: SITE_URL };
}

export function websiteLd(): Json {
  return {
    '@context': CTX,
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/products?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function breadcrumbLd(items: { name: string; path?: string }[]): Json {
  return {
    '@context': CTX,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      ...(it.path ? { item: absoluteUrl(it.path) } : {}),
    })),
  };
}

export function productLd(p: ProductDetail, offers: OfferData[]): Json {
  const prices = offers.map((o) => o.price).filter((n) => Number.isFinite(n));
  const inStock = offers.some((o) => o.inStock);
  const out: Json = {
    '@context': CTX,
    '@type': 'Product',
    name: p.title,
    sku: p.slug,
    url: absoluteUrl(`/p/${p.slug}`),
    ...(p.images?.length ? { image: p.images.map(absoluteUrl) } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...((p.summary || p.description) ? { description: p.summary || p.description } : {}),
    ...(p.category ? { category: p.category.name } : {}),
  };
  if (prices.length) {
    out.offers = {
      '@type': 'AggregateOffer',
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: prices.length,
      priceCurrency: 'INR',
      availability: `${CTX}/${inStock ? 'InStock' : 'OutOfStock'}`,
    };
  }
  return out;
}

export function articleLd(a: ArticleItem): Json {
  return {
    '@context': CTX,
    '@type': 'Article',
    headline: a.title,
    url: absoluteUrl(`/blog/${a.slug}`),
    mainEntityOfPage: absoluteUrl(`/blog/${a.slug}`),
    ...(a.cover ? { image: [absoluteUrl(a.cover)] } : {}),
    ...(a.publishedAt ? { datePublished: a.publishedAt } : {}),
    dateModified: a.updatedAt || a.publishedAt,
    author: { '@type': 'Person', name: a.author?.name || `${SITE_NAME} Editorial Team` },
    publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
  };
}

export function faqLd(faq: NonNullable<CatalogCategory['faq']>): Json | null {
  const items = faq.filter((f) => f.q && f.a);
  if (!items.length) return null;
  return {
    '@context': CTX,
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { BadgeCheck, Check, Minus } from 'lucide-react';
import Breadcrumbs from '../../components/Breadcrumbs';
import Disclaimer, { type DisclaimerVariant } from '../../components/Disclaimer';
import OfferTable from '../../components/OfferTable';
import ProductCard from '../../components/ProductCard';
import ScoreBadge, { scoreBand } from '../../components/ScoreBadge';
import ValueMetricChip from '../../components/ValueMetricChip';
import PriceChart from '../../components/product/PriceChart';
import PriceBadge from '../../components/PriceBadge';
import ProductActions from '../../components/product/ProductActions';
import ProductGallery from '../../components/product/ProductGallery';
import UnavailableNotice from '../../components/product/UnavailableNotice';
import { getPriceHistoryAll, getProduct, type ProductDetail } from '../../lib/catalog';
import { formatINR } from '../../lib/format';
import { Markdown } from '../../lib/markdown';
import JsonLd from '../../components/JsonLd';
import { breadcrumbLd, productLd } from '../../lib/seo';

// ISR: rendered on first request, refreshed every 30 min and on admin save (/api/revalidate).
export const revalidate = 1800;

export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string }>;

async function load(slug: string) {
  const data = await getProduct(slug);
  if (data === null) notFound();
  // API unreachable: throw so Next keeps serving the last good page instead of caching an empty one.
  if (data === undefined) throw new Error(`Product API unavailable for ${slug}`);
  return data;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProduct(slug);
  if (!data) return { title: 'Product' };
  const p = data.product;
  const price = p.lowestPrice != null ? ` from ${formatINR(p.lowestPrice)}` : '';
  return {
    title: `${p.title}: price, specs & Sanavia Score`,
    description: p.summary || `Compare ${p.title}${p.brand ? ` by ${p.brand}` : ''}${price} across Indian stores, with its Sanavia Score, key specs, pros and cons.`,
    alternates: { canonical: `/p/${p.slug}` },
    // Thin product pages (FR-46): noindex, follow until enriched.
    ...((p as { indexable?: boolean }).indexable === false ? { robots: { index: false, follow: true } } : {}),
    openGraph: { type: 'website', title: p.title, description: p.summary || undefined, url: `/p/${p.slug}`, ...(p.images?.[0] ? { images: [p.images[0]] } : {}) },
    twitter: { card: 'summary_large_image', title: p.title, ...(p.images?.[0] ? { images: [p.images[0]] } : {}) },
  };
}

const DEVICE_SLUG = /monitor|oximeter|glucometer|thermometer|nebuli|scale|massager/;

function disclaimerFor(p: ProductDetail): DisclaimerVariant {
  const s = p.supplement || {};
  const isSupplement = Object.values(s).some((v) => v !== undefined && v !== null && v !== '')
    || ['pricePerServing', 'pricePerGramProtein'].includes(p.category?.valueMetric?.key || '');
  if (isSupplement) return 'supplement';
  return DEVICE_SLUG.test(p.category?.slug || '') ? 'device' : 'general';
}

function specValue(v: unknown, unit?: string) {
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return `${String(v)}${unit ? ` ${unit}` : ''}`;
}

const h2 = 'font-heading text-xl font-semibold text-teal-deep';

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [{ product: p, offers, similar }, history] = await Promise.all([load(slug), getPriceHistoryAll(slug)]);
  const historyNow = history ? history.byRange[history.defaultRange] : undefined;
  const cat = p.category;
  const scores = (cat?.scoreConfig || [])
    .map((c) => ({ ...c, value: p.scores?.[c.key] }))
    .filter((c): c is typeof c & { value: number } => typeof c.value === 'number');
  const specs = (cat?.specFields || [])
    .map((f) => ({ ...f, value: p.specs?.[f.key] }))
    .filter((f) => f.value !== undefined && f.value !== null && f.value !== '');
  const sup = p.supplement || {};
  const facts = [
    sup.servingSizeG != null && { label: 'Serving size', value: `${sup.servingSizeG} g` },
    sup.servingsPerPack != null && { label: 'Servings per pack', value: String(sup.servingsPerPack) },
    sup.proteinPerServingG != null && { label: 'Protein per serving', value: `${sup.proteinPerServingG} g` },
    sup.fssaiLicense && { label: 'FSSAI licence', value: sup.fssaiLicense },
    sup.labTested != null && { label: 'Third-party lab tested', value: sup.labTested ? 'Yes' : 'No' },
  ].filter(Boolean) as { label: string; value: string }[];
  const crumbs = cat ? [{ label: cat.name, href: `/products?category=${cat.slug}` }, { label: p.title }] : [{ label: p.title }];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <JsonLd data={productLd(p, offers)} />
      <JsonLd data={breadcrumbLd([{ name: 'Home', path: '/' }, ...(cat ? [{ name: cat.name, path: `/c/${cat.slug}` }] : []), { name: p.title, path: `/p/${p.slug}` }])} />
      <Breadcrumbs items={crumbs} />

      <div className="mt-4">
        <Suspense fallback={null}><UnavailableNotice /></Suspense>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ProductGallery images={p.images || []} title={p.title} />

        <div className="min-w-0 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              {p.brand && <p className="text-sm font-medium uppercase tracking-wide text-ink-soft">{p.brand}</p>}
              <h1 className="mt-1 font-heading text-3xl font-semibold leading-tight tracking-tight text-teal-deep">{p.title}</h1>
              {cat && <p className="mt-1 text-sm text-ink-soft">{cat.name}</p>}
            </div>
            <ScoreBadge score={p.sanaviaScore ?? null} size={72} />
          </div>

          {p.summary && <p className="text-ink-soft">{p.summary}</p>}

          <div className="flex flex-wrap items-center gap-3">
            {p.lowestPrice != null && (
              <p className="text-2xl font-semibold text-ink tabular-nums">
                <span className="mr-1 text-sm font-normal text-ink-soft">from</span>{formatINR(p.lowestPrice)}
              </p>
            )}
            <ValueMetricChip value={p.valueMetric ?? null} label={cat?.valueMetric?.label || null} />
            {p.lowestPrice != null && historyNow && <PriceBadge badge={historyNow} />}
          </div>

          <ProductActions slug={p.slug} title={p.title} />

          {scores.length > 0 && (
            <section aria-labelledby="scores-h" className="rounded-2xl border border-teal-deep/10 bg-white p-5 shadow-soft">
              <h2 id="scores-h" className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Sanavia Score breakdown</h2>
              <ul className="mt-3 space-y-3">
                {scores.map((s) => {
                  const v = Math.max(0, Math.min(100, Math.round(s.value)));
                  return (
                    <li key={s.key}>
                      <div className="flex justify-between text-sm">
                        <span className="text-ink">{s.label}</span>
                        <span className="font-semibold tabular-nums text-ink">{v}</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={s.label}>
                        <div className="h-full rounded-full" style={{ width: `${v}%`, background: scoreBand(v).color }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {p.whoFor && (
            <section aria-labelledby="whofor-h" className="rounded-2xl bg-mist p-5">
              <h2 id="whofor-h" className="font-semibold text-teal-deep">Who it’s for</h2>
              <p className="mt-1 text-ink">{p.whoFor}</p>
            </section>
          )}
        </div>
      </div>

      <section aria-labelledby="prices-h" className="mt-12">
        <h2 id="prices-h" className={h2}>Prices by store</h2>
        <div className="mt-4"><OfferTable offers={offers} /></div>
      </section>

      {history && historyNow?.since && (
        <section aria-labelledby="history-h" className="mt-12">
          <h2 id="history-h" className={h2}>Price history</h2>
          {historyNow.showChart ? (
            <div className="mt-4"><PriceChart history={history} /></div>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">
              Tracking since {new Date(historyNow.since).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.
              The price graph appears after 7 days of tracking.
            </p>
          )}
        </section>
      )}

      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        {specs.length > 0 && (
          <section aria-labelledby="specs-h">
            <h2 id="specs-h" className={h2}>Key specs</h2>
            <table className="mt-4 w-full overflow-hidden rounded-2xl border border-teal-deep/10 bg-white text-sm shadow-soft">
              <tbody className="divide-y divide-teal-deep/10">
                {specs.map((s) => (
                  <tr key={s.key}>
                    <th scope="row" className="w-1/2 px-4 py-3 text-left font-medium text-ink-soft">{s.label}</th>
                    <td className="px-4 py-3 text-ink tabular-nums">{specValue(s.value, s.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {facts.length > 0 && (
          <section aria-labelledby="facts-h">
            <h2 id="facts-h" className={h2}>Supplement facts</h2>
            <dl className="mt-4 divide-y divide-teal-deep/10 rounded-2xl border border-teal-deep/10 bg-white text-sm shadow-soft">
              {facts.map((f) => (
                <div key={f.label} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-ink-soft">{f.label}</dt>
                  <dd className="font-medium text-ink tabular-nums">{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {((p.pros?.length || 0) > 0 || (p.cons?.length || 0) > 0) && (
          <section aria-labelledby="proscons-h" className="lg:col-span-2">
            <h2 id="proscons-h" className={h2}>Pros and cons</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-score-green/20 bg-white p-5 shadow-soft">
                <h3 className="font-semibold text-score-green">Pros</h3>
                <ul className="mt-2 space-y-2 text-sm text-ink">
                  {(p.pros || []).map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-score-green" aria-hidden="true" />{x}</li>)}
                </ul>
              </div>
              <div className="rounded-2xl border border-score-red/20 bg-white p-5 shadow-soft">
                <h3 className="font-semibold text-score-red">Cons</h3>
                <ul className="mt-2 space-y-2 text-sm text-ink">
                  {(p.cons || []).map((x) => <li key={x} className="flex gap-2"><Minus className="mt-0.5 h-4 w-4 shrink-0 text-score-red" aria-hidden="true" />{x}</li>)}
                </ul>
              </div>
            </div>
          </section>
        )}

        {(p.certifications?.length || 0) > 0 && (
          <section aria-labelledby="certs-h" className="lg:col-span-2">
            <h2 id="certs-h" className={h2}>Certifications</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {(p.certifications || []).map((c) => (
                <li key={c} className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1 text-sm font-medium text-teal-deep">
                  <BadgeCheck className="h-4 w-4" aria-hidden="true" /> {c}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {p.description && (
        <section aria-labelledby="about-h" className="mt-12 max-w-3xl">
          <h2 id="about-h" className={h2}>About this product</h2>
          <div className="mt-4 space-y-3 text-ink"><Markdown source={p.description} /></div>
        </section>
      )}

      <div className="mt-12"><Disclaimer variant={disclaimerFor(p)} /></div>

      {similar.length > 0 && (
        <section aria-labelledby="similar-h" className="mt-12">
          <h2 id="similar-h" className={h2}>Similar products</h2>
          <ul className="-mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" tabIndex={0} aria-label="Similar products">
            {similar.map((s) => (
              <li key={s.id} className="w-64 shrink-0 snap-start sm:w-72"><ProductCard product={s} /></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

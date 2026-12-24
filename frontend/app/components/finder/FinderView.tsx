import Link from 'next/link';
import { X } from 'lucide-react';
import ProductCard from '../ProductCard';
import { getCategories, getProducts, getStores, type CatalogCategory } from '../../lib/catalog';
import {
  activeFilters, finderHref, toQuery, withoutFilter, type ActiveFilter, type FinderParams,
} from '../../lib/finder';
import { FilterPanel, FinderProvider, FinderResults, SortSelect } from './FinderClient';

interface Props {
  params: FinderParams;
  basePath?: string;
  /** Category landing pages fix the category and hide its select. */
  lockCategory?: boolean;
  categories?: CatalogCategory[];
}

/** Server-rendered finder: filters (client), result grid, pagination and empty state. */
export default async function FinderView({ params, basePath = '/products', lockCategory, categories }: Props) {
  const [cats, stores, { list, failed }] = await Promise.all([
    categories ? Promise.resolve(categories) : getCategories(),
    getStores(),
    getProducts(toQuery(params)),
  ]);
  const category = cats.find((c) => c.slug === params.category);
  const specFields = category?.specFields || [];
  const specLabels = Object.fromEntries(specFields.map((f) => [f.key, { label: f.label, unit: f.unit }]));
  const filters = activeFilters(params, { categoryName: category?.name, specLabels })
    .filter((f) => !(lockCategory && f.keys.includes('category')));
  const relax = !failed && list.total === 0 && filters.length ? await bestRelaxation(params, filters) : null;
  const href = (changes: Record<string, string | null>) => finderHref(params, changes, basePath);

  return (
    <FinderProvider params={params} basePath={basePath}>
      <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside aria-label="Product filters" className="lg:sticky lg:top-24 lg:self-start">
          <FilterPanel
            categories={cats.map((c) => ({ _id: c._id, name: c.name, slug: c.slug, parentId: c.parentId ?? null, kind: (c as { kind?: string }).kind }))}
            specFields={specFields}
            brands={list.facets.brands}
            stores={stores}
            priceRange={list.facets.priceRange}
            activeCount={filters.length}
            lockCategory={lockCategory}
          />
        </aside>

        <section aria-label="Results" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-soft" aria-live="polite">
              {failed ? 'Results are unavailable right now.' : (
                <><span className="font-semibold text-ink tabular-nums">{list.total}</span> {list.total === 1 ? 'product' : 'products'}</>
              )}
            </p>
            <SortSelect />
          </div>

          {filters.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Active filters">
              {filters.map((f) => (
                <li key={f.keys.join()}>
                  <Link
                    href={finderHref(withoutFilter(params, f), {}, basePath)}
                    scroll={false}
                    className="inline-flex items-center gap-1 rounded-full border border-teal-deep/15 bg-white px-3 py-1 text-sm text-ink hover:bg-mist"
                    aria-label={`Remove filter ${f.label}`}
                  >
                    {f.label} <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <FinderResults>
            {failed ? (
              <div className="mt-6 rounded-2xl border border-dashed border-teal-deep/20 bg-white p-8 text-center text-ink-soft">
                We couldn’t load products just now. Please try again in a moment.
              </div>
            ) : list.items.length ? (
              <>
                <ul className="mt-6 grid grid-cols-1 gap-5 min-[520px]:grid-cols-2 xl:grid-cols-3">
                  {list.items.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}
                </ul>
                <Pagination page={list.page} totalPages={list.totalPages} href={href} />
              </>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-teal-deep/20 bg-white p-8 text-center">
                <h2 className="font-heading text-xl font-semibold text-teal-deep">No matches</h2>
                {relax ? (
                  <p className="mt-2 text-ink-soft">
                    Try without <strong className="text-ink">{relax.filter.label}</strong>:{' '}
                    <Link href={finderHref(withoutFilter(params, relax.filter), {}, basePath)} className="font-semibold text-teal-deep underline">
                      see {relax.count} {relax.count === 1 ? 'product' : 'products'}
                    </Link>
                  </p>
                ) : (
                  <p className="mt-2 text-ink-soft">Try removing a filter or widening your price range.</p>
                )}
                {filters.length > 0 && (
                  <Link href={lockCategory && params.category ? finderHref({ category: params.category }, {}, basePath) : basePath}
                    className="mt-4 inline-block text-sm font-semibold text-teal-deep underline">
                    Clear all filters
                  </Link>
                )}
              </div>
            )}
          </FinderResults>
        </section>
      </div>
    </FinderProvider>
  );
}

/** For an empty result, find the single filter whose removal brings back the most products. */
async function bestRelaxation(params: FinderParams, filters: ActiveFilter[]) {
  const tries = await Promise.all(filters.slice(0, 8).map(async (filter) => {
    const { list, failed } = await getProducts(toQuery(withoutFilter(params, filter)));
    return { filter, count: failed ? 0 : list.total };
  }));
  const best = tries.sort((a, b) => b.count - a.count)[0];
  return best && best.count > 0 ? best : null;
}

function Pagination({ page, totalPages, href }: { page: number; totalPages: number; href: (c: Record<string, string | null>) => string }) {
  if (totalPages <= 1) return null;
  const pages = new Set([1, totalPages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= totalPages));
  const sorted = [...pages].sort((a, b) => a - b);
  const link = (n: number) => href({ page: n === 1 ? null : String(n) });
  const btn = 'inline-flex h-10 min-w-10 items-center justify-center rounded-xl border px-3 text-sm font-semibold tabular-nums';
  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {page > 1 && <Link href={link(page - 1)} rel="prev" className={`${btn} border-teal-deep/20 bg-white text-teal-deep hover:bg-mist`}>Previous</Link>}
      {sorted.map((n, i) => (
        <span key={n} className="contents">
          {i > 0 && n - sorted[i - 1] > 1 && <span className="px-1 text-ink-soft" aria-hidden="true">…</span>}
          {n === page ? (
            <span aria-current="page" className={`${btn} border-teal-deep bg-teal-deep text-cream`}>{n}</span>
          ) : (
            <Link href={link(n)} className={`${btn} border-teal-deep/20 bg-white text-teal-deep hover:bg-mist`} aria-label={`Page ${n}`}>{n}</Link>
          )}
        </span>
      ))}
      {page < totalPages && <Link href={link(page + 1)} rel="next" className={`${btn} border-teal-deep/20 bg-white text-teal-deep hover:bg-mist`}>Next</Link>}
    </nav>
  );
}

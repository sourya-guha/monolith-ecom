import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Affiliate disclosure',
  description: 'How Sanavia earns affiliate commissions through Cuelinks and stores, and why commissions never change scores or rankings.',
  alternates: { canonical: '/disclosure' },
};

export default function DisclosurePage() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-8 text-ink sm:px-6">
      <Breadcrumbs items={[{ label: 'Affiliate disclosure' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Affiliate disclosure</h1>

      <div className="mt-6 space-y-4 leading-relaxed text-ink-soft">
        <p>
          Sanavia is a participant in affiliate programmes. Cuelinks and the stores we link to may pay us a commission when
          you buy a product after clicking through from this site.
        </p>
        <p>
          The commission costs you nothing extra. The price you see on the store is the price you pay.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Commissions do not change scores or rankings</h2>
        <p>
          Scores, comparisons and rankings are based on specifications, computed values and editorial assessment. A product
          that pays a higher commission is not scored higher, and a product that pays nothing is not scored lower.
          Commission rates are never a factor in how products are ordered.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Sponsored links</h2>
        <p>
          Every outbound store link on Sanavia is marked as sponsored, so you can tell it is an affiliate link.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Questions</h2>
        <p>
          If you have a question about how we earn commissions, see our{' '}
          <a className="text-teal-deep underline" href="/about">about page</a> or{' '}
          <a className="text-teal-deep underline" href="/contact">contact us</a>.
        </p>
      </div>
    </article>
  );
}

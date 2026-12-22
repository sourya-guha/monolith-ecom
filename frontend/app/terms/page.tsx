import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';
import Disclaimer from '../components/Disclaimer';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'Terms for using Sanavia, including informational use, third-party stores, prices and limitation of liability.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-8 text-ink sm:px-6">
      <Breadcrumbs items={[{ label: 'Terms' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Terms of use</h1>

      <p role="note" className="mt-6 rounded-2xl border border-amber-600/30 bg-amber-50 p-4 text-sm font-medium text-ink">
        Template — have this reviewed before launch.
      </p>

      <div className="mt-6 space-y-4 leading-relaxed text-ink-soft">
        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Informational use only</h2>
        <p>
          Sanavia provides product information, scores and comparisons for general guidance. Nothing on this site is
          medical advice, a diagnosis or a recommendation to start, stop or change any treatment.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Prices and availability</h2>
        <p>
          Prices, offers, stock and specifications come from third-party stores and may change at any time. We refresh
          them regularly, but the price shown on a store is the one that applies. Please check the store before you buy.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Purchases happen on third-party stores</h2>
        <p>
          Sanavia does not sell products. Any purchase is a contract between you and the store, and the store&rsquo;s own
          terms, delivery, returns and warranty apply.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Limitation of liability</h2>
        <p>
          To the extent permitted by law, Sanavia is not liable for any loss or damage arising from your use of this site,
          from reliance on its content, or from your dealings with a third-party store. Content is provided as is, without
          warranty of accuracy or completeness.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Acceptable use</h2>
        <p>
          Please do not misuse the site, scrape it in ways that harm its operation, or attempt to interfere with its
          services.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Governing law</h2>
        <p>These terms are governed by the laws of India.</p>
      </div>

      <div className="mt-10">
        <Disclaimer />
      </div>
    </article>
  );
}

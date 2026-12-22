import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';
import Disclaimer from '../components/Disclaimer';

export const metadata: Metadata = {
  title: 'Editorial policy',
  description: 'How Sanavia scores products, collects and refreshes prices, avoids medical claims, and handles corrections.',
  alternates: { canonical: '/editorial-policy' },
};

export default function EditorialPolicyPage() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-8 text-ink sm:px-6">
      <Breadcrumbs items={[{ label: 'Editorial policy' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Editorial policy</h1>

      <div className="mt-6 space-y-4 leading-relaxed text-ink-soft">
        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">How products are scored</h2>
        <p>
          Each product gets a <strong className="font-semibold text-ink">Sanavia Score</strong> from 0 to 100. The score is a
          weighted total of several sub-scores that reflect what matters for that category.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="font-semibold text-ink">Spec-based sub-scores</strong> are computed from listed specifications.
            Each is expressed as a percentile within the category, so a product is compared with its real peers.
          </li>
          <li>
            <strong className="font-semibold text-ink">Value score</strong> is based on price per unit, for example
            &#8377; per gram of protein or &#8377; per serving of omega-3.
          </li>
          <li>
            <strong className="font-semibold text-ink">Manually assessed sub-scores</strong> are judged by our editors where
            a spec sheet cannot capture the factor. We note the basis for these assessments.
          </li>
        </ul>
        <p>
          Scores are not influenced by affiliate commissions. See our{' '}
          <a className="text-teal-deep underline" href="/disclosure">affiliate disclosure</a>.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">How prices are collected and refreshed</h2>
        <p>
          Prices are collected from the stores we link to and shown with the date they were last checked. A price that has
          not been refreshed in 14 days is flagged as stale. The price on the store always applies at checkout.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">No medical claims</h2>
        <p>
          We do not publish claims that a product cures, treats or prevents a disease. We do not cover prescription
          medicines. Product pages describe what a product contains and what it is designed to do, and we do not
          replace advice from a doctor or dietitian.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Corrections</h2>
        <p>
          If you find an error in a price, specification, score or claim, please tell us through the{' '}
          <a className="text-teal-deep underline" href="/contact">contact page</a>, with the product link and a source if
          you have one. We check reports, correct errors and update the page. Significant corrections are noted on the
          affected page.
        </p>
      </div>

      <div className="mt-10">
        <Disclaimer />
      </div>
    </article>
  );
}

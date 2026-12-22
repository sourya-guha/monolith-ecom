import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Contact Sanavia',
  description: 'How to contact Sanavia about corrections, partnerships and general questions.',
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-8 text-ink sm:px-6">
      <Breadcrumbs items={[{ label: 'Contact' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Contact us</h1>

      <div className="mt-6 space-y-4 leading-relaxed text-ink-soft">
        <p>
          Email us at{' '}
          {/* TODO: confirm contact email */}
          <a className="font-medium text-teal-deep underline" href="mailto:hello@sanavia.in">hello@sanavia.in</a>.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">What to contact us about</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong className="font-semibold text-ink">Corrections:</strong> a wrong price, spec, score or product detail. Please include the product page link and a source if you have one.</li>
          <li><strong className="font-semibold text-ink">Partnerships:</strong> store, brand or affiliate network enquiries.</li>
          <li><strong className="font-semibold text-ink">Privacy requests:</strong> questions or requests about your data. See our <a className="text-teal-deep underline" href="/privacy">privacy page</a>.</li>
        </ul>
        <p>
          We do not offer medical advice. For health decisions, please speak with a doctor.
        </p>
      </div>
    </article>
  );
}

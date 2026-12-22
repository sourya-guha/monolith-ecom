import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What data Sanavia collects, how wishlist and compare work in your browser, and cookies set after you click through to a store.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-8 text-ink sm:px-6">
      <Breadcrumbs items={[{ label: 'Privacy' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Privacy policy</h1>

      <p role="note" className="mt-6 rounded-2xl border border-amber-600/30 bg-amber-50 p-4 text-sm font-medium text-ink">
        Template — have this reviewed before launch.
      </p>

      <div className="mt-6 space-y-4 leading-relaxed text-ink-soft">
        <p>
          This page explains what information Sanavia handles when you visit the site. We keep it to what we need to run
          the comparison service and to report on outbound clicks.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Data we collect</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="font-semibold text-ink">Click logs:</strong> when you click a store link, we record an
            anonymous event. The IP address is hashed before storage, so we do not keep your raw IP address.
          </li>
          <li>
            <strong className="font-semibold text-ink">No visitor accounts:</strong> you do not need to sign up to browse Sanavia.
          </li>
        </ul>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Wishlist and compare</h2>
        <p>
          Your wishlist and compare lists are stored only in your browser&rsquo;s localStorage. They are not sent to our
          servers and are not linked to any account. Clearing your browser data removes them.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Cookies and store links</h2>
        <p>
          After you click through to a store, the store or the affiliate network (such as Cuelinks) may set its own cookies
          to track the referral and any purchase. Those cookies are governed by their privacy policies, not ours. Please
          review the policy of the store you visit.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Analytics</h2>
        <p>
          {/* TODO: name the analytics provider and update this section before launch */}
          Analytics: [placeholder — describe the analytics tool and what it measures before launch].
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Your rights</h2>
        <p>
          India&rsquo;s Digital Personal Data Protection Act, 2023 gives you rights over your personal data, including the
          right to ask what we hold and to request correction or erasure. To make a request, write to us through the{' '}
          <a className="text-teal-deep underline" href="/contact">contact page</a>.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">Changes</h2>
        <p>We may update this policy. The date of the latest change will be shown here.</p>
      </div>
    </article>
  );
}

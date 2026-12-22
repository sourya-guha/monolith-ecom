import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';
import Disclaimer from '../components/Disclaimer';

export const metadata: Metadata = {
  title: 'About Sanavia',
  description: 'What Sanavia is, how it earns money through affiliate commissions, and what it does and does not cover.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-8 text-ink sm:px-6">
      <Breadcrumbs items={[{ label: 'About' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">About Sanavia</h1>

      <div className="mt-6 space-y-4 leading-relaxed text-ink-soft">
        <p>
          Sanavia (&ldquo;the healthy way&rdquo;) is a product comparison site for health and wellbeing products sold in India.
          We gather specifications and prices from trusted Indian online stores, score each product, and show them side by side
          so you can choose with more confidence.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">How Sanavia makes money</h2>
        <p>
          Sanavia earns affiliate commissions when you click through to a store and buy. We work with affiliate networks such as
          Cuelinks and with individual stores. The commission is paid by the store and costs you nothing extra.
        </p>
        <p>
          Commissions never buy a better position. Products are not placed higher because they pay more, and
          a commission never changes a product&rsquo;s score or ranking. Every outbound store link is marked as sponsored.
        </p>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">What we cover</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Health supplements such as protein, omega-3 and multivitamins</li>
          <li>Home health devices such as blood pressure monitors and glucometers</li>
          <li>Fitness equipment and accessories</li>
          <li>Sleep products such as sleep trackers, mattresses and pillows</li>
          <li>Wearables and fitness trackers</li>
        </ul>

        <h2 className="pt-4 font-heading text-xl font-semibold text-teal-deep">What we never cover</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Prescription medicines, or advice on starting, stopping or changing any medicine</li>
          <li>Products that claim to cure, treat or prevent diseases</li>
        </ul>
        <p>
          Read our <a className="text-teal-deep underline" href="/editorial-policy">editorial policy</a> to see how we score
          products, and our <a className="text-teal-deep underline" href="/disclosure">affiliate disclosure</a> for more on commissions.
        </p>
      </div>

      <div className="mt-10">
        <Disclaimer />
      </div>
    </article>
  );
}

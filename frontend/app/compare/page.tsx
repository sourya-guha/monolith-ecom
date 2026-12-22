import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';
import CompareClient from '../components/CompareClient';

export const metadata: Metadata = {
  title: 'Compare products',
  description: 'Compare up to four products side by side: specs, Sanavia Score, price and value.',
  robots: { index: false, follow: true },
};

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Compare' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Compare products</h1>
      <p className="mt-2 text-ink-soft">Up to 4 products side by side. The best value in each row is highlighted.</p>
      <div className="mt-8"><CompareClient /></div>
    </div>
  );
}

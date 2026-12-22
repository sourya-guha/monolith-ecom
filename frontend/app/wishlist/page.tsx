import type { Metadata } from 'next';
import Breadcrumbs from '../components/Breadcrumbs';
import WishlistClient from '../components/WishlistClient';

export const metadata: Metadata = {
  title: 'Your wishlist',
  description: 'Products you saved on Sanavia.',
  robots: { index: false, follow: true },
};

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Wishlist' }]} />
      <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-teal-deep sm:text-4xl">Your wishlist</h1>
      <p className="mt-2 text-ink-soft">Saved on this device only.</p>
      <div className="mt-8"><WishlistClient /></div>
    </div>
  );
}

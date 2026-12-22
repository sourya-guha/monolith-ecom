'use client';

import Link from 'next/link';
import { X } from 'lucide-react';
import { COMPARE_MAX, useCompare, useWishlist } from '../lib/storage';
import { useProductsBySlugs } from '../lib/useProducts';
import ProductCard from './ProductCard';

export default function WishlistClient() {
  const wishlist = useWishlist();
  const compare = useCompare();
  const { items, loading, failed } = useProductsBySlugs(wishlist.items);

  if (wishlist.count === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-teal-deep/20 bg-white p-10 text-center">
        <p className="text-ink-soft">Your wishlist is empty. Tap the heart on any product to save it here.</p>
        <Link href="/products" className="mt-4 inline-block rounded-full bg-teal-deep px-5 py-2 text-sm font-medium text-white hover:opacity-90">Browse products</Link>
      </div>
    );
  }
  if (loading) return <p className="text-ink-soft" role="status">Loading your wishlist…</p>;
  if (failed) return <p className="rounded-2xl border border-dashed border-teal-deep/20 bg-white p-8 text-center text-ink-soft">We couldn’t load your wishlist just now. Please try again in a moment.</p>;

  const compareAll = () => {
    compare.clear();
    items.slice(0, COMPARE_MAX).forEach((p) => compare.add(p.slug));
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {items.length >= 2 && (
          <Link
            href="/compare"
            onClick={compareAll}
            className="rounded-full bg-teal-deep px-5 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Compare these{items.length > COMPARE_MAX ? ` (first ${COMPARE_MAX})` : ''}
          </Link>
        )}
        <button type="button" onClick={wishlist.clear} className="text-sm text-ink-soft underline hover:text-score-red">Clear wishlist</button>
      </div>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((p) => (
          <li key={p.slug} className="relative">
            <ProductCard product={p} />
            <button
              type="button"
              onClick={() => wishlist.remove(p.slug)}
              aria-label={`Remove ${p.title} from wishlist`}
              className="absolute left-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-ink-soft shadow hover:text-score-red"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

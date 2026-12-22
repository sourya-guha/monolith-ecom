'use client';

import Link from 'next/link';
import { ArrowLeftRight, Heart } from 'lucide-react';
import { useCompare, useWishlist } from '../../lib/storage';

export default function ProductActions({ slug, title }: { slug: string; title: string }) {
  const wishlist = useWishlist();
  const compare = useCompare();
  const saved = wishlist.has(slug);
  const comparing = compare.has(slug);
  const full = !comparing && compare.count >= compare.max;
  const btn = 'inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors disabled:opacity-40';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => wishlist.toggle(slug)}
        aria-label={saved ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`}
        className={`${btn} ${saved ? 'border-score-red bg-score-red text-white' : 'border-teal-deep/20 bg-white text-teal-deep hover:bg-mist'}`}
      >
        <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /> {saved ? 'Saved' : 'Save'}
      </button>
      <button
        type="button"
        aria-pressed={comparing}
        disabled={full}
        title={full ? `You can compare up to ${compare.max} products` : undefined}
        onClick={() => compare.toggle(slug)}
        className={`${btn} ${comparing ? 'border-teal-deep bg-teal-deep text-cream' : 'border-teal-deep/20 bg-white text-teal-deep hover:bg-mist'}`}
      >
        <ArrowLeftRight className="h-4 w-4" aria-hidden="true" /> {comparing ? 'In compare' : full ? 'Compare full' : 'Compare'}
      </button>
      {compare.count > 0 && (
        <Link href={`/compare?ids=${compare.items.join(',')}`} className="text-sm font-semibold text-teal-deep underline">
          View compare ({compare.count})
        </Link>
      )}
    </div>
  );
}

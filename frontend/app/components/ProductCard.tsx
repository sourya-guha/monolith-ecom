'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeftRight, ExternalLink, Heart } from 'lucide-react';
import type { ProductCardData } from '../lib/types';
import { formatINR } from '../lib/format';
import { goUrl, SPONSORED_REL } from '../lib/links';
import { useCompare, useWishlist } from '../lib/storage';
import PriceBadge from './PriceBadge';
import ScoreBadge from './ScoreBadge';
import ValueMetricChip from './ValueMetricChip';

export default function ProductCard({ product: p }: { product: ProductCardData }) {
  const wishlist = useWishlist();
  const compare = useCompare();
  const saved = wishlist.has(p.slug);
  const comparing = compare.has(p.slug);
  const full = !comparing && compare.count >= compare.max;
  const hasDiscount = p.mrp != null && p.lowestPrice != null && p.mrp > p.lowestPrice;

  const toggleBtn = 'inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors';

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-teal-deep/10 bg-white shadow-soft transition-shadow hover:shadow-lift">
      <div className="relative aspect-[4/3] bg-mist">
        {p.image ? (
          <Image src={p.image} alt={p.title} fill sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw" className="object-contain p-4" unoptimized />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-soft">No image</div>
        )}
        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button
            type="button"
            aria-pressed={saved}
            aria-label={saved ? `Remove ${p.title} from wishlist` : `Save ${p.title} to wishlist`}
            onClick={() => wishlist.toggle(p.slug)}
            className={`${toggleBtn} ${saved ? 'border-score-red bg-score-red text-white' : 'border-teal-deep/15 bg-white text-teal-deep hover:bg-mist'}`}
          >
            <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={comparing}
            disabled={full}
            aria-label={comparing ? `Remove ${p.title} from compare` : full ? `Compare list is full (${compare.max})` : `Add ${p.title} to compare`}
            title={full ? `You can compare up to ${compare.max} products` : undefined}
            onClick={() => compare.toggle(p.slug)}
            className={`${toggleBtn} disabled:opacity-40 ${comparing ? 'border-teal-deep bg-teal-deep text-white' : 'border-teal-deep/15 bg-white text-teal-deep hover:bg-mist'}`}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {p.brand && <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{p.brand}</p>}
            <h3 className="mt-0.5 line-clamp-2 text-base font-semibold leading-snug">
              <Link href={`/p/${p.slug}`} className="text-teal-deep hover:underline">{p.title}</Link>
            </h3>
          </div>
          <ScoreBadge score={p.sanaviaScore} />
        </div>

        {p.keySpecs.length > 0 && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
            {p.keySpecs.slice(0, 3).map((s) => (
              <li key={s.key}>
                {s.label}: <span className="font-medium text-ink tabular-nums">{String(s.value)}{s.unit ? ` ${s.unit}` : ''}</span>
              </li>
            ))}
          </ul>
        )}

        <ValueMetricChip value={p.valueMetric} label={p.valueMetricLabel} />

        <div className="mt-auto pt-2">
          {p.lowestPrice != null ? (
            <div className="tabular-nums">
              <span className="text-xl font-semibold text-ink">{formatINR(p.lowestPrice)}</span>
              {hasDiscount && <s className="ml-2 text-sm text-ink-soft">{formatINR(p.mrp as number)}</s>}
              {p.store && <p className="text-xs text-score-green">Lowest at {p.store.name}</p>}
              <PriceBadge badge={p.priceBadge} className="mt-1.5" />
            </div>
          ) : (
            <p className="text-sm text-ink-soft">Price unavailable</p>
          )}
          <div className="mt-3 flex gap-2">
            {p.goUrl && p.store && (
              <a
                href={goUrl(p.goUrl)}
                target="_blank"
                rel={SPONSORED_REL}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-apricot px-3 text-sm font-semibold text-ink shadow-soft hover:brightness-95"
              >
                Visit {p.store.name} <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            <Link
              href={`/p/${p.slug}`}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-teal-deep/20 px-4 text-sm font-semibold text-teal-deep hover:bg-mist"
            >
              Details
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

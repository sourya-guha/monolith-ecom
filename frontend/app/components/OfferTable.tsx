import { ExternalLink } from 'lucide-react';
import type { OfferData } from '../lib/types';
import { formatINR, relativeTime } from '../lib/format';
import { goUrl, SPONSORED_REL } from '../lib/links';
import { AffiliateDisclosure } from './Disclaimer';

export default function OfferTable({ offers, now }: { offers: OfferData[]; now?: number }) {
  if (!offers.length) {
    return <p className="rounded-2xl bg-mist p-4 text-sm text-ink-soft">No store prices available right now.</p>;
  }
  const rows = [...offers].sort((a, b) => a.price - b.price);
  const latest = offers.map((o) => o.lastCheckedAt).filter(Boolean).sort().pop() || null;

  return (
    <section aria-label="Prices by store" className="space-y-3">
      <AffiliateDisclosure />
      <ul className="divide-y divide-teal-deep/10 overflow-hidden rounded-2xl border border-teal-deep/10 bg-white shadow-soft">
        {rows.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-medium text-ink">{o.store.name}</p>
              {o.isLowest && (
                <span className="mt-1 inline-block rounded-full bg-score-green/10 px-2.5 py-0.5 text-xs font-semibold text-score-green">
                  Lowest at {o.store.name}
                </span>
              )}
              <p className={`mt-1 text-xs ${o.inStock ? 'text-score-green' : 'text-score-red'}`}>
                {o.inStock ? 'In stock' : 'Out of stock'}
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-lg font-semibold text-ink">{formatINR(o.price)}</p>
              {o.mrp != null && o.mrp > o.price && (
                <p className="text-xs text-ink-soft">
                  <s>{formatINR(o.mrp)}</s>
                  {o.discountPct ? <span className="ml-1.5 font-semibold text-score-green">{o.discountPct}% off</span> : null}
                </p>
              )}
            </div>
            <a
              href={goUrl(o.goUrl)}
              target="_blank"
              rel={SPONSORED_REL}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-apricot px-4 text-sm font-semibold text-ink shadow-soft hover:brightness-95"
            >
              Visit {o.store.name} <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-soft">Prices last checked {relativeTime(latest, now)}. Prices and stock can change on the store.</p>
    </section>
  );
}

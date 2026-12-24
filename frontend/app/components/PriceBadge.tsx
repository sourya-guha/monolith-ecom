import { TrendingDown } from 'lucide-react';
import type { PriceBadgeData } from '../lib/types';
import { formatINR } from '../lib/format';

/**
 * FR-37 honest price badges, from tracked price history only:
 * "Lowest in 90 days" (≥ 90 days of history) and "₹X less than last month" (≥ 5% below the
 * 30-day average, ≥ 30 days of history). Never compares against MRP. Renders nothing otherwise.
 */
export default function PriceBadge({ badge, className = '' }: { badge?: PriceBadgeData | null; className?: string }) {
  if (!badge) return null;
  const items: string[] = [];
  if (badge.lowest90d) items.push('Lowest in 90 days');
  if (badge.belowAvg30dPct != null && badge.belowAvg30dAmount != null && badge.belowAvg30dAmount > 0) {
    items.push(`${formatINR(badge.belowAvg30dAmount)} less than last month`);
  }
  if (!items.length) return null;
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`}>
      {items.map((t) => (
        <li key={t} className="inline-flex items-center gap-1 rounded-full bg-score-green/10 px-2 py-0.5 text-xs font-medium text-score-green">
          <TrendingDown className="h-3 w-3" aria-hidden="true" />{t}
        </li>
      ))}
    </ul>
  );
}

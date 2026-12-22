'use client';

import { useSearchParams } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';

/** Shown after /go/:offerId redirects back here because the offer is gone (`?unavailable=1`). */
export default function UnavailableNotice() {
  const sp = useSearchParams();
  if (sp.get('unavailable') !== '1') return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl border border-score-amber/30 bg-score-amber/10 p-4 text-sm text-ink">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-score-amber" aria-hidden="true" />
      <p>That store offer is no longer available — here are current prices.</p>
    </div>
  );
}

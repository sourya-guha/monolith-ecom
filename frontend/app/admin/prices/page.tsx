'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { priceAdminApi, type PriceAnomaly } from '../../lib/api';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** FR-32: price jumps over 70% that the refresh did not apply, waiting for approve / reject. */
export default function PriceAnomaliesPage() {
  const [items, setItems] = useState<PriceAnomaly[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setItems((await priceAdminApi.listAnomalies()).items); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load anomalies'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function resolve(a: PriceAnomaly, action: 'approve' | 'reject') {
    setBusy(a.offerId);
    try {
      await priceAdminApi.resolveAnomaly(a.offerId, action);
      toast.success(action === 'approve' ? `Applied ${inr.format(a.pendingPrice.price)}` : 'Rejected; old price kept');
      setItems((xs) => (xs || []).filter((x) => x.offerId !== a.offerId));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally { setBusy(null); }
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Price anomalies</h1>
      <p className="mb-4 text-sm opacity-70">
        The daily refresh holds back any new price more than 70% away from the stored one (feed glitch or pack-size change).
        Check the store page, then approve or reject. A rejected price is flagged again if the feed keeps showing it.
      </p>
      {error && <div className="alert alert-error mb-3 py-2 text-sm">{error}</div>}
      {!items && !error && <div className="py-12 text-center"><span className="loading loading-spinner loading-md" /></div>}
      {items && !items.length && <p className="py-8 text-center opacity-60">No anomalies waiting.</p>}
      {items && items.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
          <table className="table table-sm">
            <thead>
              <tr><th>Product</th><th>Store</th><th className="text-right">Current</th><th className="text-right">New</th><th className="text-right">Change</th><th>Seen</th><th /></tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.offerId}>
                  <td>{a.product ? a.product.title : '—'}</td>
                  <td>
                    <a href={a.storeUrl} target="_blank" rel="noopener noreferrer" className="link">{a.store?.name || a.store?.domain || 'store'}</a>
                  </td>
                  <td className="text-right tabular-nums">{inr.format(a.price)}</td>
                  <td className="text-right tabular-nums">{inr.format(a.pendingPrice.price)}</td>
                  <td className={`text-right tabular-nums ${a.changePct != null && a.changePct > 0 ? 'text-error' : 'text-success'}`}>
                    {a.changePct != null ? `${a.changePct > 0 ? '+' : ''}${a.changePct}%` : '—'}
                  </td>
                  <td>{new Date(a.pendingPrice.seenAt).toLocaleDateString('en-IN')}</td>
                  <td className="whitespace-nowrap text-right">
                    <button type="button" className="btn btn-success btn-xs mr-1" disabled={busy === a.offerId} onClick={() => resolve(a, 'approve')}>Approve</button>
                    <button type="button" className="btn btn-ghost btn-xs" disabled={busy === a.offerId} onClick={() => resolve(a, 'reject')}>Reject</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

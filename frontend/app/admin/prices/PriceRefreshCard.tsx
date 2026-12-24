'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { priceAdminApi, type DbSize, type JobRun } from '../../lib/api';

const WARN_MB = 400;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const BADGE: Record<JobRun['status'], string> = { ok: 'badge-success', partial: 'badge-warning', failed: 'badge-error', running: 'badge-info' };

/** FR-35: last price refresh, run history, DB size and Run now. */
export default function PriceRefreshCard() {
  const [runs, setRuns] = useState<JobRun[]>([]);
  const [size, setSize] = useState<DbSize | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([priceAdminApi.listRuns('priceRefresh', 30), priceAdminApi.dbSize()]);
      setRuns(r.runs); setSize(s); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load the price refresh report'); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // poll while a run is in progress
  const running = runs[0]?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [running, load]);

  async function runNow() {
    setBusy(true);
    try {
      await priceAdminApi.runNow('priceRefresh');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the run');
    } finally { setBusy(false); }
  }

  const last = runs[0];
  const s = last?.summary;
  const counts = s ? [
    ['Stores', `${s.stores - s.storesFailed}/${s.stores}`], ['Offers checked', s.offersChecked],
    ['Price changes', s.priceChanges], ['Stock changes', s.stockChanges], ['Anomalies', s.anomalies],
    ['Missing', s.missing], ['Gone', s.gone], ['Reactivated', s.reactivated],
  ] as const : [];

  return (
    <div className="mb-6 rounded-lg bg-base-100 p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Daily price refresh</h2>
        <div className="flex items-center gap-2">
          <Link href="/admin/prices" className="btn btn-ghost btn-sm">Anomalies</Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={runNow} disabled={busy || running}>
            {running ? 'Running…' : busy ? 'Starting…' : 'Run now'}
          </button>
        </div>
      </div>
      {error && <div className="alert alert-error mb-3 py-2 text-sm">{error}</div>}
      {!last && !error && <p className="text-sm opacity-60">No run yet. The refresh runs daily at 03:30 IST.</p>}
      {last && (
        <>
          <p className="text-sm">
            Last run {when(last.startedAt)} <span className={`badge badge-sm ${BADGE[last.status]}`}>{last.status}</span>
            <span className="opacity-60"> · {last.trigger}{s ? ` · ${(s.ms / 1000).toFixed(0)} s` : ''}</span>
          </p>
          {counts.length > 0 && (
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {counts.map(([k, v]) => (
                <div key={k} className="rounded bg-base-200 px-3 py-2">
                  <dt className="text-xs opacity-60">{k}</dt>
                  <dd className="font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {!!last.errorLog?.length && (
            <ul className="mt-3 text-sm text-error">
              {last.errorLog.map((e, i) => <li key={i}>{e.scope}: {e.message}</li>)}
            </ul>
          )}
        </>
      )}
      {size && (
        <p className={`mt-3 text-sm ${size.totalMB >= WARN_MB ? 'font-semibold text-warning' : 'opacity-70'}`}>
          Database {size.totalMB} MB of {size.limitMB} MB (data {size.dataMB}, indexes {size.indexMB})
          {size.totalMB >= WARN_MB ? ': over 400 MB, plan compacting old price history.' : ''}
        </p>
      )}
      {runs.length > 1 && (
        <div className="mt-3">
          <button type="button" className="link text-sm" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Hide' : 'Show'} run history ({runs.length})
          </button>
          {showAll && (
            <div className="mt-2 overflow-x-auto">
              <table className="table table-xs">
                <thead><tr><th>Started</th><th>Status</th><th>Trigger</th><th className="text-right">Checked</th><th className="text-right">Changes</th><th className="text-right">Failed stores</th></tr></thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r._id}>
                      <td>{when(r.startedAt)}</td><td>{r.status}</td><td>{r.trigger}</td>
                      <td className="text-right">{r.summary?.offersChecked ?? '—'}</td>
                      <td className="text-right">{r.summary ? r.summary.priceChanges + r.summary.stockChanges : '—'}</td>
                      <td className="text-right">{r.summary?.storesFailed ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

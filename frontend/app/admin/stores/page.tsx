'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw, Search } from 'lucide-react';
import { adminApi, AppApiError, type AdminStore } from '../../lib/api';

const PILL: Record<string, string> = {
  open: 'badge-success',
  approved: 'badge-success',
  pending: 'badge-warning',
  rejected: 'badge-error',
  missing: 'badge-ghost',
};

const hours = (h?: number) => (h == null ? '—' : h % 24 === 0 ? `${h / 24}d` : `${h}h`);
const money = (n?: number) => (n == null ? '—' : `₹${n}`);

function commission(s: AdminStore) {
  const c = s.cuelinks;
  if (c?.payout == null) return '—';
  const pct = /percent|%/i.test(c.payoutType || '');
  return `${c.payout}${pct ? '%' : ''}${c.payoutType ? ` ${c.payoutType}` : ''}`;
}

export default function AdminStores() {
  const [items, setItems] = useState<AdminStore[]>([]);
  const [q, setQ] = useState('');
  const [linkableOnly, setLinkableOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await adminApi.listStores({ limit: 200 });
      setItems(r.items);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((s) =>
      (!linkableOnly || s.linkable) &&
      (!needle || s.name.toLowerCase().includes(needle) || s.domain.includes(needle)));
  }, [items, q, linkableOnly]);

  const patch = (s: AdminStore, body: Parameters<typeof adminApi.updateStore>[1]) =>
    adminApi.updateStore(s._id, body)
      .then((r) => setItems((xs) => xs.map((x) => (x._id === s._id ? r.store : x))))
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Update failed'));

  const editLogo = (s: AdminStore) => {
    const logo = window.prompt('Logo URL', s.logo || '');
    if (logo !== null && logo !== (s.logo || '')) patch(s, { logo });
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await adminApi.syncStores();
      toast.success(`Sync done: ${Object.entries(r.summary).map(([k, v]) => `${k} ${v}`).join(', ')}`);
      await load();
    } catch (e) {
      if (e instanceof AppApiError && e.status === 409) toast.error('A sync is already running — try again shortly');
      else toast.error(e instanceof Error ? e.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Stores <span className="text-sm font-normal opacity-60">({rows.length})</span></h1>
        <button className="btn btn-primary btn-sm gap-1" onClick={sync} disabled={syncing}>
          <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Syncing…' : 'Sync now'}
        </button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="input input-bordered input-sm flex items-center gap-2">
          <Search size={14} />
          <input placeholder="Search name or domain…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="checkbox checkbox-sm" checked={linkableOnly} onChange={(e) => setLinkableOnly(e.target.checked)} />
          Linkable only
        </label>
      </div>
      {error && <div className="alert alert-error mb-3 py-2 text-sm">{error}</div>}
      <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
        <table className="table table-sm">
          <thead>
            <tr><th>Logo</th><th>Store</th><th>Access</th><th>Commission</th><th>Cookie</th><th>EPC 7d / 90d</th><th>Active</th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="text-center"><span className="loading loading-spinner loading-sm" /></td></tr>}
            {!loading && rows.map((s) => {
              const st = s.cuelinks?.accessStatus || 'unknown';
              return (
                <tr key={s._id}>
                  <td>
                    <button type="button" title="Edit logo URL" onClick={() => editLogo(s)} className="flex h-8 w-8 items-center justify-center overflow-hidden rounded bg-base-200 text-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {s.logo ? <img src={s.logo} alt="" className="h-full w-full object-contain" /> : '+'}
                    </button>
                  </td>
                  <td><div className="font-medium">{s.name}</div><div className="text-xs opacity-60">{s.domain}</div></td>
                  <td><span className={`badge badge-sm ${PILL[st] || 'badge-ghost'}`}>{st}</span></td>
                  <td>{commission(s)}</td>
                  <td>{hours(s.cuelinks?.cookieDuration)}</td>
                  <td>{money(s.cuelinks?.epc7d)} / {money(s.cuelinks?.epc90d)}</td>
                  <td>
                    <input type="checkbox" className="toggle toggle-sm toggle-success" checked={s.active} onChange={(e) => patch(s, { active: e.target.checked })} />
                  </td>
                </tr>
              );
            })}
            {!loading && !rows.length && <tr><td colSpan={7} className="text-center opacity-60">No stores found</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

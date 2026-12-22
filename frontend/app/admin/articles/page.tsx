'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { adminApi, type AdminArticle } from '../../lib/api';

export default function AdminArticles() {
  const [items, setItems] = useState<AdminArticle[]>([]);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');

  const key = JSON.stringify([page, status]);
  const loading = loadedKey !== key;

  useEffect(() => {
    let cancelled = false;
    adminApi.listArticles({ page, status })
      .then((r) => { if (!cancelled) { setItems(r.items); setTotalPages(r.totalPages); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load'); })
      .finally(() => { if (!cancelled) setLoadedKey(key); });
    return () => { cancelled = true; };
  }, [page, status, key]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Articles</h1>
        <Link href="/admin/articles/new" className="btn btn-primary btn-sm gap-1"><Plus size={14} /> New article</Link>
      </div>
      <select className="select select-bordered select-sm mb-4" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All statuses</option>
        <option value="published">Published</option>
        <option value="draft">Draft</option>
      </select>
      {error && <div className="alert alert-error mb-3 py-2 text-sm">{error}</div>}
      <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
        <table className="table table-sm">
          <thead><tr><th>Title</th><th>Status</th><th>Updated</th><th /></tr></thead>
          <tbody>
            {loading && <tr><td colSpan={4} className="text-center"><span className="loading loading-spinner loading-sm" /></td></tr>}
            {!loading && items.map((a) => (
              <tr key={a._id}>
                <td><div className="font-medium">{a.title}</div><div className="text-xs opacity-60">/{a.slug}</div></td>
                <td><span className={`badge badge-sm ${a.status === 'published' ? 'badge-success' : 'badge-ghost'}`}>{a.status}</span></td>
                <td>{a.updatedAt ? new Date(a.updatedAt).toLocaleDateString() : '—'}</td>
                <td className="text-right"><Link href={`/admin/articles/${a._id}`} className="btn btn-ghost btn-xs">Edit</Link></td>
              </tr>
            ))}
            {!loading && !items.length && <tr><td colSpan={4} className="text-center opacity-60">No articles yet</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-sm">
        <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
        <span>Page {page} / {Math.max(1, totalPages)}</span>
        <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
      </div>
    </div>
  );
}

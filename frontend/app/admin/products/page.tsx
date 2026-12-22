'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { adminApi, type AdminCategory, type AdminProduct } from '../../lib/api';

export default function AdminProducts() {
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.listCategories().then((r) => setCategories(r.items)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const key = JSON.stringify([page, debouncedQ, categoryId, status]);
  const loading = loadedKey !== key;

  useEffect(() => {
    let cancelled = false;
    adminApi.listProducts({ page, q: debouncedQ, categoryId, status })
      .then((r) => { if (!cancelled) { setItems(r.items); setTotalPages(r.totalPages); setTotal(r.total); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load'); })
      .finally(() => { if (!cancelled) setLoadedKey(key); });
    return () => { cancelled = true; };
  }, [page, debouncedQ, categoryId, status, key]);

  const catName = (id: string) => categories.find((c) => c._id === id)?.name || '—';

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Products <span className="text-sm font-normal opacity-60">({total})</span></h1>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm gap-1"><Plus size={14} /> New product</Link>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="input input-bordered input-sm flex items-center gap-2">
          <Search size={14} />
          <input placeholder="Search title…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="select select-bordered select-sm" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <select className="select select-bordered select-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
      </div>
      {error && <div className="alert alert-error mb-3 py-2 text-sm">{error}</div>}
      <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
        <table className="table table-sm">
          <thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Lowest price</th><th>Offers</th><th /></tr></thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="text-center"><span className="loading loading-spinner loading-sm" /></td></tr>}
            {!loading && items.map((p) => (
              <tr key={p._id}>
                <td><div className="font-medium">{p.title}</div><div className="text-xs opacity-60">{p.brand}</div></td>
                <td>{catName(p.categoryId)}</td>
                <td><span className={`badge badge-sm ${p.status === 'published' ? 'badge-success' : 'badge-ghost'}`}>{p.status}</span></td>
                <td>{p.lowestPrice != null ? `₹${p.lowestPrice}` : '—'}</td>
                <td>{p.offerCount ?? 0}</td>
                <td className="text-right"><Link href={`/admin/products/${p._id}`} className="btn btn-ghost btn-xs">Edit</Link></td>
              </tr>
            ))}
            {!loading && !items.length && <tr><td colSpan={6} className="text-center opacity-60">No products found</td></tr>}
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

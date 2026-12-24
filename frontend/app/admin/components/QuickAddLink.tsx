'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { AlertTriangle, Check, Search, X } from 'lucide-react';
import CategoryOptions from '../../components/CategoryOptions';
import {
  adminApi,
  AppApiError,
  type AdminCategory,
  type AdminProduct,
  type ClaimWarning,
  type LinkPreview,
  type OfferSaveResult,
} from '../../lib/api';

interface Picked {
  id: string;
  title: string;
  slug?: string;
}

interface Props {
  /** When set, the product is fixed (e.g. embedded in the product editor). */
  productId?: string;
  onSaved?: (result: OfferSaveResult) => void;
}

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

export default function QuickAddLink({ productId, onSaved }: Props) {
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const [mode, setMode] = useState<'pick' | 'create'>('pick');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [np, setNp] = useState({ title: '', brand: '', categoryId: '', image: '' });

  const [price, setPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [inStock, setInStock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const searchSeq = useRef(0);

  // Categories are only needed when creating a product.
  useEffect(() => {
    if (productId || mode !== 'create' || categories.length) return;
    adminApi.listCategories().then((r) => setCategories(r.items)).catch(() => toast.error('Could not load categories'));
  }, [productId, mode, categories.length]);

  // Debounced product search.
  useEffect(() => {
    if (productId || mode !== 'pick' || !search.trim()) {
      setResults([]);
      return;
    }
    const seq = ++searchSeq.current;
    const t = setTimeout(() => {
      adminApi
        .listProducts({ q: search.trim(), limit: 8 })
        .then((r) => { if (seq === searchSeq.current) setResults(r.items); })
        .catch(() => { if (seq === searchSeq.current) setResults([]); });
    }, 300);
    return () => clearTimeout(t);
  }, [search, mode, productId]);

  async function runPreview() {
    if (!url.trim()) return;
    setPreviewing(true);
    setPreviewError('');
    setPreview(null);
    setFormError('');
    setWarnings([]);
    try {
      setPreview(await adminApi.previewLink(url.trim()));
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  }

  function addAnother() {
    setUrl(''); setPreview(null); setPrice(''); setMrp(''); setInStock(true);
    setFormError(''); setWarnings([]); setPreviewError('');
  }

  const productReady = productId
    ? true
    : mode === 'pick'
      ? !!picked
      : !!(np.title.trim() && np.categoryId);
  const canSave = !!preview?.store && price.trim() !== '' && Number(price) >= 0 && productReady && !saving;

  async function save() {
    if (!preview?.store) return;
    setSaving(true);
    setFormError('');
    setWarnings([]);
    try {
      const base = { url: preview.normalisedUrl || url.trim(), price: Number(price), mrp: num(mrp) ?? null, inStock };
      const body = productId
        ? { ...base, productId }
        : mode === 'pick'
          ? { ...base, productId: picked!.id }
          : { ...base, product: { title: np.title.trim(), brand: np.brand.trim() || undefined, categoryId: np.categoryId, image: np.image.trim() || undefined } };
      const r = await adminApi.saveOffer(body);
      const ws: string[] = [];
      if (r.warning) ws.push(r.warning);
      const cw = (r as unknown as { claimWarnings?: ClaimWarning[] }).claimWarnings;
      cw?.forEach((c) => ws.push(`Claim words in ${c.field}: ${c.words.join(', ')}`));
      setWarnings(ws);
      if (!productId) setPicked({ id: r.product.id, title: picked?.title || np.title, slug: r.product.slug });
      if (!productId) setMode('pick');
      toast.success(
        <span>
          Offer {r.created ? 'created' : 'updated'}{r.live ? '' : ' (not live yet)'}.{' '}
          <Link href={`/p/${r.product.slug}`} className="underline" target="_blank">View /p/{r.product.slug}</Link>
        </span>,
      );
      onSaved?.(r);
      // keep the product, clear store-specific fields
      setUrl(''); setPreview(null); setPrice(''); setMrp(''); setInStock(true);
    } catch (e) {
      const status = e instanceof AppApiError ? e.status : undefined;
      setFormError(
        status === 422
          ? `${e instanceof Error ? e.message : 'Unprocessable'} — check that the store exists (sync campaigns or add it) and the category is valid.`
          : e instanceof Error ? e.message : 'Save failed',
      );
    } finally {
      setSaving(false);
    }
  }

  const store = preview?.store;
  const field = 'input input-bordered input-sm w-full';

  return (
    <div className="space-y-5">
      {/* 1. URL */}
      <section className="card bg-base-100 shadow-sm">
        <div className="card-body gap-3">
          <h2 className="card-title text-base">1. Store product URL</h2>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); runPreview(); }}>
            <input className={field} placeholder="https://www.muscleblaze.com/…" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="btn btn-primary btn-sm" disabled={previewing || !url.trim()}>
              {previewing ? <span className="loading loading-spinner loading-xs" /> : 'Preview'}
            </button>
          </form>
          {previewError && <div className="alert alert-error py-2 text-sm">{previewError}</div>}

          {preview && !store && (
            <div className="alert alert-error py-2 text-sm">
              <X size={16} /> Unknown store: no store matches this URL. Sync campaigns or add the store first.
            </div>
          )}
          {preview && store && (
            <div className="rounded-lg border border-base-300 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                {store.logo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={store.logo} alt="" className="h-8 w-8 rounded object-contain" />
                )}
                <span className="font-semibold">{store.name}</span>
                <span className={`badge ${store.linkable ? 'badge-success' : 'badge-warning'}`}>campaign: {store.accessStatus}</span>
                <span className={`badge gap-1 ${preview.affiliated ? 'badge-success' : 'badge-error'}`}>
                  {preview.affiliated ? <Check size={12} /> : <X size={12} />} affiliated
                </span>
              </div>
              {preview.trackingUrl && <div className="mt-2 break-all font-mono text-xs opacity-70">{preview.trackingUrl}</div>}
              {preview.error && <div className="mt-2 text-xs text-error">Conversion error: {preview.error}</div>}
              {(!preview.affiliated || !store.linkable) && (
                <div className="alert alert-warning mt-2 py-2 text-sm">
                  <AlertTriangle size={16} /> Not affiliated / store not linkable — you can still save, but the offer will be saved inactive.
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. Product */}
      {!productId && (
        <section className="card bg-base-100 shadow-sm">
          <div className="card-body gap-3">
            <div className="flex items-center justify-between">
              <h2 className="card-title text-base">2. Product</h2>
              <div className="join">
                <button type="button" className={`btn btn-xs join-item ${mode === 'pick' ? 'btn-active' : ''}`} onClick={() => setMode('pick')}>Pick existing</button>
                <button type="button" className={`btn btn-xs join-item ${mode === 'create' ? 'btn-active' : ''}`} onClick={() => setMode('create')}>Create new</button>
              </div>
            </div>

            {mode === 'pick' && (
              <>
                {picked ? (
                  <div className="flex items-center justify-between rounded-lg bg-base-200 px-3 py-2 text-sm">
                    <span>Selected: <b>{picked.title}</b></span>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPicked(null)}>Change</button>
                  </div>
                ) : (
                  <>
                    {!!preview?.matchedProducts.length && (
                      <div>
                        <div className="mb-1 text-xs font-semibold opacity-70">Suggested matches</div>
                        <div className="flex flex-wrap gap-2">
                          {preview.matchedProducts.map((m) => (
                            <button key={m.id} type="button" className="btn btn-outline btn-xs" onClick={() => setPicked({ id: m.id, title: m.title, slug: m.slug })}>
                              {m.title} {m.status === 'draft' && <span className="badge badge-ghost badge-xs">draft</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <label className="input input-bordered input-sm flex items-center gap-2">
                      <Search size={14} />
                      <input className="grow" placeholder="Search products by title…" value={search} onChange={(e) => setSearch(e.target.value)} />
                    </label>
                    {results.length > 0 && (
                      <ul className="menu menu-sm rounded-lg border border-base-300 p-1">
                        {results.map((p) => (
                          <li key={p._id}>
                            <button type="button" onClick={() => { setPicked({ id: p._id, title: p.title, slug: p.slug }); setSearch(''); setResults([]); }}>
                              {p.title} <span className="opacity-50">{p.brand}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </>
            )}

            {mode === 'create' && (
              <div className="grid gap-2 sm:grid-cols-2">
                <input className={field} placeholder="Title *" value={np.title} onChange={(e) => setNp({ ...np, title: e.target.value })} />
                <input className={field} placeholder="Brand" value={np.brand} onChange={(e) => setNp({ ...np, brand: e.target.value })} />
                <select className="select select-bordered select-sm w-full" value={np.categoryId} onChange={(e) => setNp({ ...np, categoryId: e.target.value })}>
                  <option value="">Category *</option>
                  <CategoryOptions categories={categories} valueKey="_id" />
                </select>
                <input className={field} placeholder="Image URL" value={np.image} onChange={(e) => setNp({ ...np, image: e.target.value })} />
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. Price */}
      <section className="card bg-base-100 shadow-sm">
        <div className="card-body gap-3">
          <h2 className="card-title text-base">{productId ? '2' : '3'}. Price</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs">Price (₹) *
              <input type="number" min={0} className={field} value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
            <label className="text-xs">MRP (₹)
              <input type="number" min={0} className={field} value={mrp} onChange={(e) => setMrp(e.target.value)} />
            </label>
            <label className="flex items-end gap-2 pb-1 text-sm">
              <input type="checkbox" className="checkbox checkbox-sm" checked={inStock} onChange={(e) => setInStock(e.target.checked)} /> In stock
            </label>
          </div>
          {formError && <div className="alert alert-error py-2 text-sm">{formError}</div>}
          {warnings.map((w) => (
            <div key={w} className="alert alert-warning py-2 text-sm"><AlertTriangle size={16} /> {w}</div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={!canSave} onClick={save}>
              {saving ? <span className="loading loading-spinner loading-xs" /> : 'Save offer'}
            </button>
            {(picked || productId) && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={addAnother}>
                Add another store for this product
              </button>
            )}
            {picked?.slug && !productId && (
              <Link href={`/p/${picked.slug}`} target="_blank" className="btn btn-link btn-sm">View /p/{picked.slug}</Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

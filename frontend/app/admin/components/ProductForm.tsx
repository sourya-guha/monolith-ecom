'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import {
  adminApi,
  type AdminCategory,
  type AdminOffer,
  type AdminProduct,
  type ClaimWarning,
  type SupplementInfo,
} from '../../lib/api';
import StringList from './StringList';
import CategoryOptions from '../../components/CategoryOptions';
import QuickAddLink from './QuickAddLink';

type SpecValue = string | number | boolean | null;

interface FormState {
  title: string;
  brand: string;
  categoryId: string;
  summary: string;
  whoFor: string;
  images: string;
  specs: Record<string, SpecValue>;
  scores: Record<string, number>;
  goals: string[];
  pros: string[];
  cons: string[];
  certifications: string[];
  supplement: SupplementInfo;
  status: 'draft' | 'published';
}

const EMPTY: FormState = {
  title: '', brand: '', categoryId: '', summary: '', whoFor: '', images: '',
  specs: {}, scores: {}, goals: [], pros: [], cons: [], certifications: [], supplement: {}, status: 'draft',
};

const field = 'input input-bordered input-sm w-full';

function isSupplementCategory(c?: AdminCategory) {
  if (!c) return false;
  return !!c.valueMetric?.key || !!c.specFields?.some((f) => /serving|protein/i.test(f.key));
}

export default function ProductForm({ productId }: { productId?: string }) {
  const router = useRouter();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [offers, setOffers] = useState<AdminOffer[]>([]);
  const [slug, setSlug] = useState('');
  const [loading, setLoading] = useState(!!productId);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'details' | 'offers'>('details');
  const [claims, setClaims] = useState<ClaimWarning[]>([]);
  const [error, setError] = useState('');

  const category = useMemo(() => categories.find((c) => c._id === form.categoryId), [categories, form.categoryId]);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  function load(p: AdminProduct) {
    setSlug(p.slug);
    setForm({
      title: p.title, brand: p.brand || '', categoryId: p.categoryId, summary: p.summary || '', whoFor: p.whoFor || '',
      images: (p.images || []).join('\n'),
      specs: { ...(p.specs || {}) }, scores: { ...(p.scores || {}) },
      goals: p.goals || [], pros: p.pros || [], cons: p.cons || [], certifications: p.certifications || [],
      supplement: { ...(p.supplement || {}) }, status: p.status,
    });
  }

  useEffect(() => {
    adminApi.listCategories().then((r) => setCategories(r.items)).catch(() => toast.error('Could not load categories'));
  }, []);

  useEffect(() => {
    if (!productId) return;
    adminApi.getProduct(productId)
      .then((r) => { load(r.product); setOffers(r.offers); setClaims(r.claimWarnings); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load product'))
      .finally(() => setLoading(false));
  }, [productId]);

  async function refreshOffers() {
    if (!productId) return;
    const r = await adminApi.getProduct(productId);
    setOffers(r.offers);
  }

  async function removeOffer(id: string) {
    if (!confirm('Delete this offer?')) return;
    try {
      await adminApi.deleteOffer(id);
      toast.success('Offer deleted');
      await refreshOffers();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  async function save() {
    setError('');
    if (!form.title.trim() || !form.categoryId) { setError('Title and category are required.'); return; }
    setSaving(true);
    try {
      const specs: Record<string, SpecValue> = {};
      for (const [k, v] of Object.entries(form.specs)) if (v !== '' && v !== null && v !== undefined) specs[k] = v;
      const supplement: SupplementInfo = {};
      if (isSupplementCategory(category)) {
        for (const [k, v] of Object.entries(form.supplement)) if (v !== '' && v !== undefined && v !== null) (supplement as Record<string, unknown>)[k] = v;
      }
      const body: Partial<AdminProduct> = {
        title: form.title.trim(), brand: form.brand.trim() || undefined, categoryId: form.categoryId,
        summary: form.summary, whoFor: form.whoFor,
        images: form.images.split('\n').map((s) => s.trim()).filter(Boolean),
        specs, scores: form.scores, goals: form.goals, pros: form.pros, cons: form.cons,
        certifications: form.certifications, supplement, status: form.status,
      };
      if (productId) {
        const r = await adminApi.updateProduct(productId, body);
        load(r.product);
        setClaims(r.claimWarnings);
        toast.success('Product saved');
      } else {
        const r = await adminApi.createProduct(body);
        toast.success('Product created');
        router.replace(`/admin/products/${r.product._id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <span className="loading loading-spinner" />;

  const supp = isSupplementCategory(category);
  const sup = form.supplement;
  const setSup = (k: keyof SupplementInfo, v: number | string | boolean | undefined) =>
    set('supplement', { ...sup, [k]: v });
  const numOrUndef = (v: string) => (v === '' ? undefined : Number(v));

  return (
    <div className="max-w-4xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{productId ? 'Edit product' : 'New product'}</h1>
        {slug && <Link href={`/p/${slug}`} target="_blank" className="link text-sm">View /p/{slug}</Link>}
      </div>

      {productId && (
        <div role="tablist" className="tabs tabs-boxed mb-4 w-fit">
          <button role="tab" className={`tab ${tab === 'details' ? 'tab-active' : ''}`} onClick={() => setTab('details')}>Details</button>
          <button role="tab" className={`tab ${tab === 'offers' ? 'tab-active' : ''}`} onClick={() => setTab('offers')}>Offers ({offers.length})</button>
        </div>
      )}

      {tab === 'offers' && productId ? (
        <div className="space-y-5">
          <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
            <table className="table table-sm">
              <thead><tr><th>Store</th><th>Price</th><th>Status</th><th /></tr></thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o._id}>
                    <td>{typeof o.storeId === 'string' ? o.storeId : o.storeId.name}</td>
                    <td>₹{o.price}{o.mrp ? <span className="ml-1 text-xs line-through opacity-50">₹{o.mrp}</span> : null}{!o.inStock && <span className="badge badge-ghost badge-sm ml-2">OOS</span>}</td>
                    <td><span className={`badge badge-sm ${o.status === 'active' ? 'badge-success' : o.status === 'stale' ? 'badge-warning' : 'badge-ghost'}`}>{o.status}</span></td>
                    <td className="text-right"><button className="btn btn-ghost btn-xs text-error" onClick={() => removeOffer(o._id)}>Delete</button></td>
                  </tr>
                ))}
                {!offers.length && <tr><td colSpan={4} className="text-center opacity-60">No offers yet</td></tr>}
              </tbody>
            </table>
          </div>
          <h2 className="font-semibold">Add / update an offer</h2>
          <QuickAddLink productId={productId} onSaved={refreshOffers} />
        </div>
      ) : (
        <div className="space-y-5">
          {claims.length > 0 && (
            <div className="alert alert-warning text-sm">
              <AlertTriangle size={16} />
              <div>Claim guard: {claims.map((c) => `${c.field} (${c.words.join(', ')})`).join('; ')}. Rephrase to facts, not health claims.</div>
            </div>
          )}

          <section className="card bg-base-100 shadow-sm"><div className="card-body gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs">Title *<input className={field} value={form.title} onChange={(e) => set('title', e.target.value)} /></label>
              <label className="text-xs">Brand<input className={field} value={form.brand} onChange={(e) => set('brand', e.target.value)} /></label>
              <label className="text-xs">Category *
                <select className="select select-bordered select-sm w-full" value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  <option value="">Select…</option>
                  <CategoryOptions categories={categories} valueKey="_id" />
                </select>
              </label>
              <label className="flex items-end gap-2 pb-1 text-sm">
                <input type="checkbox" className="toggle toggle-success toggle-sm" checked={form.status === 'published'} onChange={(e) => set('status', e.target.checked ? 'published' : 'draft')} />
                {form.status === 'published' ? 'Published' : 'Draft'}
              </label>
            </div>
            <label className="text-xs">Summary<textarea className="textarea textarea-bordered w-full text-sm" rows={2} value={form.summary} onChange={(e) => set('summary', e.target.value)} /></label>
            <label className="text-xs">Who it&apos;s for<input className={field} value={form.whoFor} onChange={(e) => set('whoFor', e.target.value)} /></label>
            <label className="text-xs">Image URLs (one per line)<textarea className="textarea textarea-bordered w-full text-sm" rows={2} value={form.images} onChange={(e) => set('images', e.target.value)} /></label>
          </div></section>

          {category && !!category.specFields?.length && (
            <section className="card bg-base-100 shadow-sm"><div className="card-body gap-3">
              <h2 className="card-title text-base">Specs</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {category.specFields.map((f) => {
                  const v = form.specs[f.key];
                  const setSpec = (nv: SpecValue) => set('specs', { ...form.specs, [f.key]: nv });
                  const label = f.unit ? `${f.label} (${f.unit})` : f.label;
                  if (f.type === 'bool') {
                    return (
                      <label key={f.key} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="checkbox checkbox-sm" checked={v === true} onChange={(e) => setSpec(e.target.checked)} /> {label}
                      </label>
                    );
                  }
                  if (f.type === 'enum') {
                    return (
                      <label key={f.key} className="text-xs">{label}
                        <select className="select select-bordered select-sm w-full" value={String(v ?? '')} onChange={(e) => setSpec(e.target.value)}>
                          <option value="">—</option>
                          {(f.enumValues || []).map((ev) => <option key={ev} value={ev}>{ev}</option>)}
                        </select>
                      </label>
                    );
                  }
                  return (
                    <label key={f.key} className="text-xs">{label}
                      <input
                        type={f.type === 'number' ? 'number' : 'text'}
                        className={field}
                        value={v === null || v === undefined ? '' : String(v)}
                        onChange={(e) => setSpec(f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                      />
                    </label>
                  );
                })}
              </div>
            </div></section>
          )}

          {category && !!category.scoreConfig?.length && (
            <section className="card bg-base-100 shadow-sm"><div className="card-body gap-3">
              <h2 className="card-title text-base">Scores (0–100)</h2>
              {category.scoreConfig.map((s) => {
                const v = form.scores[s.key];
                if (s.source === 'computed') {
                  return (
                    <div key={s.key} className="flex items-center justify-between text-sm">
                      <span>{s.label} <span className="badge badge-ghost badge-sm">computed</span></span>
                      <span className="font-mono">{v ?? '—'}</span>
                    </div>
                  );
                }
                return (
                  <label key={s.key} className="block text-sm">
                    <div className="flex justify-between"><span>{s.label}</span><span className="font-mono">{v ?? '—'}</span></div>
                    <input
                      type="range" min={0} max={100} className="range range-primary range-xs"
                      value={v ?? 0}
                      onChange={(e) => set('scores', { ...form.scores, [s.key]: Number(e.target.value) })}
                    />
                  </label>
                );
              })}
            </div></section>
          )}

          <section className="card bg-base-100 shadow-sm"><div className="card-body grid gap-4 sm:grid-cols-2">
            <StringList label="Pros" values={form.pros} onChange={(v) => set('pros', v)} />
            <StringList label="Cons" values={form.cons} onChange={(v) => set('cons', v)} />
            <StringList label="Goals" values={form.goals} onChange={(v) => set('goals', v)} suggestions={category?.goals} />
            <StringList label="Certifications" values={form.certifications} onChange={(v) => set('certifications', v)} placeholder="e.g. FSSAI, ISO 22000" />
          </div></section>

          {supp && (
            <section className="card bg-base-100 shadow-sm"><div className="card-body gap-3">
              <h2 className="card-title text-base">Supplement details</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs">Serving size (g)<input type="number" className={field} value={sup.servingSizeG ?? ''} onChange={(e) => setSup('servingSizeG', numOrUndef(e.target.value))} /></label>
                <label className="text-xs">Servings per pack<input type="number" className={field} value={sup.servingsPerPack ?? ''} onChange={(e) => setSup('servingsPerPack', numOrUndef(e.target.value))} /></label>
                <label className="text-xs">Protein per serving (g)<input type="number" className={field} value={sup.proteinPerServingG ?? ''} onChange={(e) => setSup('proteinPerServingG', numOrUndef(e.target.value))} /></label>
                <label className="text-xs">FSSAI licence<input className={field} value={sup.fssaiLicense ?? ''} onChange={(e) => setSup('fssaiLicense', e.target.value)} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="checkbox checkbox-sm" checked={!!sup.labTested} onChange={(e) => setSup('labTested', e.target.checked)} /> Lab tested</label>
              </div>
            </div></section>
          )}

          {error && <div className="alert alert-error py-2 text-sm">{error}</div>}
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>
              {saving ? <span className="loading loading-spinner loading-xs" /> : productId ? 'Save changes' : 'Create product'}
            </button>
            <Link href="/admin/products" className="btn btn-ghost btn-sm">Back to list</Link>
          </div>
        </div>
      )}
    </div>
  );
}

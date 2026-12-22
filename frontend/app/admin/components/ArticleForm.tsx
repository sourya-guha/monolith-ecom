'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { adminApi, type AdminArticle, type ClaimWarning } from '../../lib/api';
import { Markdown } from '../../lib/markdown';
import StringList from './StringList';

const field = 'input input-bordered input-sm w-full';

const slugPreview = (t: string) =>
  t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface FormState {
  title: string; slug: string; excerpt: string; cover: string; body: string;
  authorName: string; authorBio: string; authorCredentials: string; reviewedBy: string;
  tags: string[]; sources: { title: string; url: string }[]; seoTitle: string; seoDescription: string; status: 'draft' | 'published';
}

const EMPTY: FormState = {
  title: '', slug: '', excerpt: '', cover: '', body: '', authorName: '', authorBio: '', authorCredentials: '',
  reviewedBy: '', tags: [], sources: [], seoTitle: '', seoDescription: '', status: 'draft',
};

export default function ArticleForm({ articleId }: { articleId?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [publishedAt, setPublishedAt] = useState<string | undefined>();
  const [loading, setLoading] = useState(!!articleId);
  const [saving, setSaving] = useState(false);
  const [claims, setClaims] = useState<ClaimWarning[]>([]);
  const [error, setError] = useState('');

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  function load(a: AdminArticle) {
    setPublishedAt(a.publishedAt);
    setForm({
      title: a.title, slug: a.slug, excerpt: a.excerpt || '', cover: a.cover || '', body: a.body || '',
      authorName: a.author?.name || '', authorBio: a.author?.bio || '', authorCredentials: a.author?.credentials || '',
      reviewedBy: a.reviewedBy || '', tags: a.tags || [], sources: (a.sources || []).map((s) => ({ title: s.title || '', url: s.url })), seoTitle: a.seo?.title || '', seoDescription: a.seo?.description || '',
      status: a.status,
    });
  }

  useEffect(() => {
    if (!articleId) return;
    adminApi.getArticle(articleId)
      .then((r) => { load(r.article); setClaims(r.claimWarnings); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load article'))
      .finally(() => setLoading(false));
  }, [articleId]);

  async function save() {
    setError('');
    if (form.title.trim().length < 2) { setError('Title is required.'); return; }
    setSaving(true);
    try {
      const body: Partial<AdminArticle> = {
        title: form.title.trim(), excerpt: form.excerpt, cover: form.cover.trim(), body: form.body,
        author: { name: form.authorName, bio: form.authorBio, credentials: form.authorCredentials },
        reviewedBy: form.reviewedBy, tags: form.tags,
        sources: form.sources.filter((s) => s.url.trim()).map((s) => ({ title: s.title.trim(), url: s.url.trim() })),
        seo: { title: form.seoTitle, description: form.seoDescription },
        status: form.status,
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
      };
      if (articleId) {
        const r = await adminApi.updateArticle(articleId, body);
        load(r.article);
        setClaims(r.claimWarnings);
        toast.success('Article saved');
      } else {
        const r = await adminApi.createArticle(body);
        toast.success('Article created');
        router.replace(`/admin/articles/${r.article._id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!articleId || !confirm('Delete this article?')) return;
    try {
      await adminApi.deleteArticle(articleId);
      router.replace('/admin/articles');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  if (loading) return <span className="loading loading-spinner" />;

  return (
    <div className="max-w-6xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{articleId ? 'Edit article' : 'New article'}</h1>
        <Link href="/admin/articles" className="btn btn-ghost btn-sm">Back</Link>
      </div>

      {claims.length > 0 && (
        <div className="alert alert-warning mb-4 items-start text-sm">
          <AlertTriangle size={16} />
          <div>
            <div className="font-semibold">Possible health-claim wording (review before publishing)</div>
            <ul className="list-disc pl-5">
              {claims.map((c) => <li key={c.field}><b>{c.field}</b>: {c.words.join(', ')}</li>)}
            </ul>
          </div>
        </div>
      )}
      {error && <div className="alert alert-error mb-4 py-2 text-sm">{error}</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block text-xs font-semibold">Title
            <input className={field} value={form.title} onChange={(e) => set('title', e.target.value)} />
          </label>
          <label className="block text-xs font-semibold">Slug
            <input className={field} value={form.slug} placeholder={slugPreview(form.title) || 'auto from title'} onChange={(e) => set('slug', e.target.value)} />
          </label>
          <label className="block text-xs font-semibold">Excerpt
            <textarea className="textarea textarea-bordered w-full" rows={2} value={form.excerpt} onChange={(e) => set('excerpt', e.target.value)} />
          </label>
          <label className="block text-xs font-semibold">Cover image URL
            <input className={field} value={form.cover} onChange={(e) => set('cover', e.target.value)} />
          </label>
          <label className="block text-xs font-semibold">Body (Markdown — use <code>[product:slug]</code> to embed a product)
            <textarea className="textarea textarea-bordered h-96 w-full font-mono text-xs" value={form.body} onChange={(e) => set('body', e.target.value)} />
          </label>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg bg-base-100 p-4 shadow-sm">
            <div className="mb-1 text-xs font-semibold opacity-60">Preview</div>
            {form.cover && /^https?:\/\//.test(form.cover) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.cover} alt="" className="mb-2 max-h-40 rounded object-cover" />
            )}
            <h2 className="text-xl font-bold">{form.title || 'Untitled'}</h2>
            {form.excerpt && <p className="text-sm opacity-70">{form.excerpt}</p>}
            <div className="text-sm"><Markdown source={form.body} /></div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg bg-base-100 p-4 shadow-sm">
            <label className="block text-xs font-semibold">Author name
              <input className={field} value={form.authorName} onChange={(e) => set('authorName', e.target.value)} />
            </label>
            <label className="block text-xs font-semibold">Author credentials
              <input className={field} value={form.authorCredentials} onChange={(e) => set('authorCredentials', e.target.value)} />
            </label>
            <label className="col-span-2 block text-xs font-semibold">Author bio
              <textarea className="textarea textarea-bordered w-full" rows={2} value={form.authorBio} onChange={(e) => set('authorBio', e.target.value)} />
            </label>
            <label className="col-span-2 block text-xs font-semibold">Reviewed by
              <input className={field} value={form.reviewedBy} onChange={(e) => set('reviewedBy', e.target.value)} />
            </label>
            <div className="col-span-2"><StringList label="Tags" values={form.tags} onChange={(v) => set('tags', v)} /></div>
            <div className="col-span-2 space-y-2">
              <div className="text-xs font-semibold">Sources (max 20)</div>
              {form.sources.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <input className={field} placeholder="Title" aria-label={`Source ${i + 1} title`} value={s.title}
                    onChange={(e) => set('sources', form.sources.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
                  <input className={field} placeholder="https://…" aria-label={`Source ${i + 1} URL`} value={s.url}
                    onChange={(e) => set('sources', form.sources.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('sources', form.sources.filter((_, j) => j !== i))}>Remove</button>
                </div>
              ))}
              {form.sources.length < 20 && (
                <button type="button" className="btn btn-outline btn-xs" onClick={() => set('sources', [...form.sources, { title: '', url: '' }])}>Add source</button>
              )}
            </div>
            <label className="col-span-2 block text-xs font-semibold">SEO title
              <input className={field} value={form.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} />
            </label>
            <label className="col-span-2 block text-xs font-semibold">SEO description
              <textarea className="textarea textarea-bordered w-full" rows={2} value={form.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} />
            </label>
            <label className="block text-xs font-semibold">Status
              <select className="select select-bordered select-sm w-full" value={form.status} onChange={(e) => set('status', e.target.value as FormState['status'])}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </label>
            <div className="text-xs font-semibold">Published at
              <div className="mt-2 font-normal opacity-70">{publishedAt ? new Date(publishedAt).toLocaleString() : 'Set when first published'}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        {articleId && <button className="btn btn-ghost btn-sm text-error" onClick={remove}>Delete</button>}
      </div>
    </div>
  );
}

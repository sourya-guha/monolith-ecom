'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Download, Upload } from 'lucide-react';
import { adminApi, type ImportCommitResult, type ImportPreview } from '../../lib/api';

const SAMPLE = [
  'product_slug,title,brand,category_slug,image_url,store_url,price,mrp,in_stock,spec.proteinPerServingG,spec.servingSizeG,spec.servingsPerPack',
  ',Whey Protein 1kg,ExampleBrand,protein,https://example.com/whey.jpg,https://www.example-store.com/whey-1kg,2499,2999,true,24,32,30',
  'creatine-200g,Creatine Monohydrate 200g,ExampleBrand,protein,,https://www.example-store.com/creatine,799,,true,,,',
].join('\n') + '\n';

const MAX_BYTES = 1024 * 1024;

function downloadSample() {
  const url = URL.createObjectURL(new Blob([SAMPLE], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sanavia-import-sample.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminImport() {
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportCommitResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = (text: string) => { setCsv(text); setPreview(null); setResult(null); setError(''); };

  const pickFile = async (f?: File) => {
    if (!f) return;
    if (f.size > MAX_BYTES) { setError('File is larger than 1MB'); return; }
    reset(await f.text());
  };

  const run = async (kind: 'preview' | 'commit') => {
    setBusy(true); setError('');
    try {
      if (kind === 'preview') setPreview(await adminApi.importPreview(csv));
      else {
        const r = await adminApi.importCommit(csv);
        setResult(r);
        toast.success(`Imported: ${r.summary.offersCreated} new, ${r.summary.offersUpdated} updated offers`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">CSV import</h1>
        <button type="button" className="btn btn-sm btn-ghost gap-1" onClick={downloadSample}><Download size={14} /> Sample CSV</button>
      </div>

      {!result && (
        <div className="card bg-base-100 shadow-sm">
          <div className="card-body gap-3">
            <p className="text-sm opacity-70">
              Columns: <code>product_slug, title, brand, category_slug, image_url, store_url, price, mrp, in_stock, spec.&lt;key&gt;</code>.
              Required: title, category_slug, store_url, price. Max 500 rows. Imported products stay as drafts.
            </p>
            <input type="file" accept=".csv,text/csv" className="file-input file-input-bordered file-input-sm" onChange={(e) => pickFile(e.target.files?.[0])} />
            <textarea className="textarea textarea-bordered h-48 font-mono text-xs" placeholder="…or paste CSV here" value={csv} onChange={(e) => reset(e.target.value)} />
            {error && <div className="alert alert-error py-2 text-sm">{error}</div>}
            <div className="flex gap-2">
              <button className="btn btn-primary btn-sm gap-1" disabled={busy || !csv.trim()} onClick={() => run('preview')}>
                <Upload size={14} /> {busy && !preview ? 'Checking…' : 'Preview'}
              </button>
              {preview && preview.valid > 0 && (
                <button className="btn btn-success btn-sm" disabled={busy} onClick={() => run('commit')}>
                  {busy ? 'Importing… (≈5 rows/sec)' : `Import ${preview.valid} valid row${preview.valid === 1 ? '' : 's'}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {preview && !result && (
        <div className="mt-4">
          <div className="mb-2 text-sm">
            {preview.total} rows · <span className="text-success">{preview.valid} valid</span> · <span className={preview.invalid ? 'text-error' : ''}>{preview.invalid} with errors</span>
            {preview.invalid > 0 && ' (invalid rows are skipped on import)'}
          </div>
          <div className="overflow-x-auto rounded-lg bg-base-100 shadow-sm">
            <table className="table table-sm">
              <thead><tr><th>Row</th><th>Title</th><th>Category</th><th>Store</th><th>Price</th><th>Result</th></tr></thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={r.ok ? '' : 'bg-error/10'}>
                    <td>{r.row}</td>
                    <td>{r.title}<div className="text-xs opacity-60">{r.slug}</div></td>
                    <td>{r.category}</td>
                    <td>{r.store || '—'}{r.store && r.linkable === false && <span className="badge badge-warning badge-xs ml-1">not linkable</span>}</td>
                    <td>{r.price ?? '—'}</td>
                    <td>
                      {r.ok
                        ? <span className="badge badge-success badge-sm">{r.productExists ? 'update' : 'new'}</span>
                        : <ul className="text-xs text-error">{r.errors.map((e, i) => <li key={i}><b>{e.field}</b>: {e.message}</li>)}</ul>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && (
        <div className="card bg-base-100 shadow-sm">
          <div className="card-body gap-3">
            <h2 className="card-title text-base">Import complete</h2>
            <div className="stats stats-vertical sm:stats-horizontal border border-base-300">
              <div className="stat py-2"><div className="stat-title">Products created</div><div className="stat-value text-2xl">{result.summary.productsCreated}</div></div>
              <div className="stat py-2"><div className="stat-title">Offers new / updated</div><div className="stat-value text-2xl">{result.summary.offersCreated} / {result.summary.offersUpdated}</div></div>
              <div className="stat py-2"><div className="stat-title">Inactive</div><div className="stat-value text-2xl">{result.summary.inactive}</div></div>
              <div className="stat py-2"><div className="stat-title">Skipped / failed</div><div className="stat-value text-2xl">{result.summary.skipped} / {result.summary.failed}</div></div>
            </div>
            {result.results.filter((r) => r.status === 'failed' || r.warning).map((r) => (
              <div key={r.row} className="text-sm text-warning-content/80">Row {r.row}: {r.message || r.warning}</div>
            ))}
            <div><button className="btn btn-sm" onClick={() => reset('')}>Import another file</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

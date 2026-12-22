'use client';

import { useState } from 'react';
import { X } from 'lucide-react';

interface Props {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}

export default function StringList({ label, values, onChange, suggestions = [], placeholder }: Props) {
  const [draft, setDraft] = useState('');
  const add = (v: string) => {
    const t = v.trim();
    if (t && !values.includes(t)) onChange([...values, t]);
    setDraft('');
  };
  const extra = suggestions.filter((s) => !values.includes(s));
  return (
    <div>
      <div className="mb-1 text-xs font-semibold">{label}</div>
      <ul className="mb-2 space-y-1">
        {values.map((v, i) => (
          <li key={`${v}-${i}`} className="flex items-center justify-between rounded bg-base-200 px-2 py-1 text-sm">
            <span>{v}</span>
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((_, j) => j !== i))}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      <input
        className="input input-bordered input-sm w-full"
        value={draft}
        placeholder={placeholder || 'Type and press Enter'}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(draft); } }}
        onBlur={() => add(draft)}
      />
      {extra.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {extra.map((s) => (
            <button key={s} type="button" className="badge badge-outline badge-sm" onClick={() => add(s)}>+ {s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

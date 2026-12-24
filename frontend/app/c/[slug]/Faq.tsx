import { ChevronDown } from 'lucide-react';
import { Markdown } from '../../lib/markdown';

export default function Faq({ faq }: { faq: { q: string; a: string }[] }) {
  if (!faq.length) return null;
  return (
    <section aria-labelledby="faq-heading" className="mt-14 max-w-3xl">
      <h2 id="faq-heading" className="font-heading text-2xl font-semibold text-teal-deep">Frequently asked questions</h2>
      <div className="mt-4 space-y-3">
        {faq.map((f, i) => (
          <details key={i} className="group rounded-2xl border border-teal-deep/10 bg-white p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-ink">
              {f.q}
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 text-ink-soft"><Markdown source={f.a} /></div>
          </details>
        ))}
      </div>
    </section>
  );
}

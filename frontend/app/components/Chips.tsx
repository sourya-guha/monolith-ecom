import Link from 'next/link';
import type { ReactNode } from 'react';

const base =
  'inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors';
const idle = 'border-teal-deep/15 bg-white text-ink hover:bg-mist';
const active = 'border-teal-deep bg-teal-deep text-cream';

export function Chip({ children, selected, onClick }: { children: ReactNode; selected?: boolean; onClick?: () => void }) {
  return (
    <button type="button" aria-pressed={!!selected} onClick={onClick} className={`${base} ${selected ? active : idle}`}>
      {children}
    </button>
  );
}

export function ChipLink({ href, children, selected }: { href: string; children: ReactNode; selected?: boolean }) {
  return (
    <Link href={href} aria-current={selected ? 'true' : undefined} className={`${base} ${selected ? active : idle}`}>
      {children}
    </Link>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

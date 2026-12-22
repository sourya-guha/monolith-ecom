'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeftRight, ChevronDown, Heart, Menu, Search, X } from 'lucide-react';
import Logo from './Logo';
import { useCompare, useWishlist } from '../lib/storage';
import type { NavCategory } from '../lib/categories';

function CountBadge({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-apricot px-1 text-center text-[11px] font-semibold leading-5 text-ink tabular-nums">
      {n}
    </span>
  );
}

export default function HeaderClient({ categories }: { categories: NavCategory[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const wishlist = useWishlist();
  const compare = useCompare();

  // The admin area renders its own full-screen shell.
  if (pathname?.startsWith('/admin')) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    setOpen(false);
    router.push(`/products?q=${encodeURIComponent(term)}`);
  };

  const linkCls = 'rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-mist';
  const iconBtn = 'relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-teal-deep hover:bg-mist';

  const search = (
    <form onSubmit={submit} role="search" className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        placeholder="Search products"
        aria-label="Search products"
        className="h-10 w-full rounded-xl border border-teal-deep/15 bg-white pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft focus:border-sage focus:outline-none"
      />
    </form>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-teal-deep/10 bg-cream/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Logo />

        <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Main">
          <Link href="/products" className={linkCls}>Finder</Link>
          <div className="group relative">
            <button type="button" className={`${linkCls} inline-flex items-center gap-1`} aria-haspopup="true">
              Categories <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="invisible absolute left-0 top-full w-60 rounded-2xl border border-teal-deep/10 bg-white p-2 opacity-0 shadow-lift transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
              {categories.map((c) => (
                <Link key={c.slug} href={`/c/${c.slug}`} className="block rounded-xl px-3 py-2 text-sm text-ink hover:bg-mist">
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
          <Link href="/blog" className={linkCls}>Guides</Link>
        </nav>

        <div className="ml-auto hidden w-64 lg:block">{search}</div>

        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <Link href="/wishlist" className={iconBtn} aria-label={`Wishlist, ${wishlist.count} saved`}>
            <Heart className="h-5 w-5" aria-hidden="true" />
            <CountBadge n={wishlist.count} />
          </Link>
          <Link href="/compare" className={iconBtn} aria-label={`Compare, ${compare.count} selected`}>
            <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            <CountBadge n={compare.count} />
          </Link>
          <button
            type="button"
            className={`${iconBtn} lg:hidden`}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-teal-deep/10 bg-cream px-4 pb-5 pt-3 lg:hidden">
          {search}
          <nav className="mt-3 flex flex-col" aria-label="Mobile">
            <Link href="/products" className={linkCls} onClick={() => setOpen(false)}>Finder</Link>
            <Link href="/blog" className={linkCls} onClick={() => setOpen(false)}>Guides</Link>
            <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-ink-soft">Categories</p>
            {categories.map((c) => (
              <Link key={c.slug} href={`/c/${c.slug}`} className={linkCls} onClick={() => setOpen(false)}>
                {c.name}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}

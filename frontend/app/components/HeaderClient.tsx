'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeftRight, ArrowRight, ChevronDown, Heart, Menu, Search, X } from 'lucide-react';
import Logo from './Logo';
import { useCompare, useWishlist } from '../lib/storage';
import { MENU_TYPES_PER_GROUP, type NavTree } from '../lib/categories';

function CountBadge({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-apricot px-1 text-center text-[11px] font-semibold leading-5 text-ink tabular-nums">
      {n}
    </span>
  );
}

const PANEL_ID = 'categories-menu';

/** Desktop mega menu: groups as columns, up to 5 types each, "See all" to the group page (FR-43). */
function MegaMenu({ tree, linkCls }: { tree: NavTree; linkCls: string }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Close on clicks outside (and on link clicks, see the panel's onClick).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const links = () => Array.from(panelRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-col]') ?? []);
  const focusFirst = () => requestAnimationFrame(() => links()[0]?.focus());

  const onButtonKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); focusFirst(); }
    if (e.key === 'Escape') setOpen(false);
  };

  // Arrow keys move within the panel (up/down: next link, left/right: next column); Esc closes.
  const onPanelKey = (e: React.KeyboardEvent) => {
    const all = links();
    const i = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btnRef.current?.focus(); return; }
    if (i < 0) return;
    const col = Number(all[i].dataset.col);
    let target: HTMLAnchorElement | undefined;
    if (e.key === 'ArrowDown') target = all[(i + 1) % all.length];
    else if (e.key === 'ArrowUp') target = all[(i - 1 + all.length) % all.length];
    else if (e.key === 'ArrowRight') target = all.find((a) => Number(a.dataset.col) === col + 1) ?? all[0];
    else if (e.key === 'ArrowLeft') {
      const prev = all.filter((a) => Number(a.dataset.col) === col - 1);
      target = prev[0] ?? all.filter((a) => Number(a.dataset.col) === Math.max(...all.map((x) => Number(x.dataset.col))))[0];
    } else if (e.key === 'Home') target = all[0];
    else if (e.key === 'End') target = all[all.length - 1];
    if (target) { e.preventDefault(); target.focus(); }
  };

  const tier1 = tree.groups.filter((g) => g.tier !== 2);
  const tier2 = tree.groups.filter((g) => g.tier === 2);
  const itemCls = 'block rounded-lg px-2 py-1.5 text-sm text-ink hover:bg-mist focus:bg-mist';
  // Column index of each block, for left/right arrow navigation.
  const ungroupedCol = tier1.length;
  const tier2Col = (i: number) => tier1.length + (tree.ungrouped.length ? 1 : 0) + i;

  return (
    <div ref={wrapRef} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        ref={btnRef}
        type="button"
        className={`${linkCls} inline-flex items-center gap-1`}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onButtonKey}
      >
        Categories <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div
        id={PANEL_ID}
        ref={panelRef}
        hidden={!open}
        onKeyDown={onPanelKey}
        onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}
        className="absolute left-0 top-full z-50 w-[min(56rem,calc(100vw-3rem))] rounded-2xl border border-teal-deep/10 bg-white p-5 shadow-lift"
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3 xl:grid-cols-4">
          {tier1.map((g, c) => {
            return (
              <div key={g.slug}>
                <Link href={`/c/${g.slug}`} data-col={c} className="block rounded-lg px-2 py-1 font-heading text-sm font-semibold text-teal-deep hover:bg-mist focus:bg-mist">
                  {g.name}
                </Link>
                <ul className="mt-1">
                  {g.types.slice(0, MENU_TYPES_PER_GROUP).map((t) => (
                    <li key={t.slug}><Link href={`/c/${t.slug}`} data-col={c} className={itemCls}>{t.name}</Link></li>
                  ))}
                  <li>
                    <Link href={`/c/${g.slug}`} data-col={c} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-sage hover:bg-mist focus:bg-mist">
                      See all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> {g.name}</span>
                    </Link>
                  </li>
                </ul>
              </div>
            );
          })}
          {tree.ungrouped.length > 0 && (
              <div>
                <p className="px-2 py-1 font-heading text-sm font-semibold text-teal-deep">{tier1.length ? 'More' : 'Categories'}</p>
                <ul className="mt-1">
                  {tree.ungrouped.map((t) => (
                    <li key={t.slug}><Link href={`/c/${t.slug}`} data-col={ungroupedCol} className={itemCls}>{t.name}</Link></li>
                  ))}
                </ul>
              </div>
          )}
        </div>
        {tier2.length > 0 && (
          <div className="mt-5 border-t border-teal-deep/10 pt-4">
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Other health topics</p>
            <ul className="mt-1 flex flex-wrap gap-x-2">
              {tier2.map((g, i) => (
                <li key={g.slug}><Link href={`/c/${g.slug}`} data-col={tier2Col(i)} className={itemCls}>{g.name}</Link></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/** Mobile: accordion of groups, each expanding to its types (FR-43). */
function MobileCategories({ tree, linkCls, onNavigate }: { tree: NavTree; linkCls: string; onNavigate: () => void }) {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  return (
    <>
      <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-ink-soft">Categories</p>
      {tree.groups.map((g) => {
        const expanded = openSlug === g.slug;
        const panelId = `m-group-${g.slug}`;
        return (
          <div key={g.slug}>
            <button
              type="button"
              className={`${linkCls} flex w-full items-center justify-between text-left`}
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpenSlug(expanded ? null : g.slug)}
            >
              <span>{g.name}{g.tier === 2 && <span className="ml-2 text-xs text-ink-soft">(other topics)</span>}</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <ul id={panelId} hidden={!expanded} className="mb-2 ml-3 border-l border-teal-deep/10 pl-2">
              {g.types.map((t) => (
                <li key={t.slug}><Link href={`/c/${t.slug}`} className={`${linkCls} block`} onClick={onNavigate}>{t.name}</Link></li>
              ))}
              <li>
                <Link href={`/c/${g.slug}`} className={`${linkCls} block font-semibold text-sage`} onClick={onNavigate}>
                  See all {g.name}
                </Link>
              </li>
            </ul>
          </div>
        );
      })}
      {tree.ungrouped.map((t) => (
        <Link key={t.slug} href={`/c/${t.slug}`} className={linkCls} onClick={onNavigate}>{t.name}</Link>
      ))}
    </>
  );
}

export default function HeaderClient({ tree }: { tree: NavTree }) {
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
          <MegaMenu tree={tree} linkCls={linkCls} />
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
        <div
          className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-teal-deep/10 bg-cream px-4 pb-5 pt-3 lg:hidden"
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
        >
          {search}
          <nav className="mt-3 flex flex-col" aria-label="Mobile">
            <Link href="/products" className={linkCls} onClick={() => setOpen(false)}>Finder</Link>
            <Link href="/blog" className={linkCls} onClick={() => setOpen(false)}>Guides</Link>
            <MobileCategories tree={tree} linkCls={linkCls} onNavigate={() => setOpen(false)} />
          </nav>
        </div>
      )}
    </header>
  );
}

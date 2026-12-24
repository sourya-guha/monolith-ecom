'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FileText, Home, IndianRupee, Link2, LogOut, Package, Store, Upload } from 'lucide-react';
import { useAuth } from '../lib/auth-context';

const NAV = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: Home },
  { href: '/admin/links/new', label: 'Quick Add Link', icon: Link2 },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/stores', label: 'Stores', icon: Store },
  { href: '/admin/import', label: 'Import', icon: Upload },
  { href: '/admin/articles', label: 'Articles', icon: FileText },
  { href: '/admin/prices', label: 'Price anomalies', icon: IndianRupee },
];

export default function AdminShell({ children }: { children: ReactNode }) {
  const { user, token, isLoading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/admin/login';
  const authed = !!token && user?.role === 'admin';

  useEffect(() => {
    if (!isLoading && !authed && !isLogin) router.replace('/admin/login');
  }, [isLoading, authed, isLogin, router]);

  if (isLogin) return <>{children}</>;

  // Light daisyUI theme scoped to the admin area; covers the public navbar/footer.
  return (
    <div data-theme="light" className="fixed inset-0 z-[60] overflow-auto bg-base-200 text-base-content">
      {isLoading || !authed ? (
        <div className="flex min-h-screen items-center justify-center">
          <span className="loading loading-spinner loading-lg" />
        </div>
      ) : (
        <div className="flex min-h-screen">
          <aside className="flex w-56 shrink-0 flex-col border-r border-base-300 bg-base-100">
            <div className="px-4 py-5 text-lg font-bold">Sanavia Admin</div>
            <nav className="flex-1 space-y-1 px-2">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== '/admin/dashboard' && pathname.startsWith(href));
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${active ? 'bg-primary text-primary-content' : 'hover:bg-base-200'}`}
                  >
                    <Icon size={16} /> {label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-base-300 p-3 text-xs">
              <div className="mb-2 truncate opacity-70">{user?.email}</div>
              <button type="button" onClick={logout} className="btn btn-sm btn-ghost w-full justify-start gap-2">
                <LogOut size={14} /> Logout
              </button>
            </div>
          </aside>
          <main className="min-w-0 flex-1 p-6">{children}</main>
        </div>
      )}
    </div>
  );
}

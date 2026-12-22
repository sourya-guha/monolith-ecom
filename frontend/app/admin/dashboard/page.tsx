'use client';

import Link from 'next/link';
import { Link2, Package } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';

export default function AdminDashboard() {
  const { user } = useAuth();
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <p className="mt-1 text-sm opacity-70">Welcome back, {user?.firstName || user?.email}.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link href="/admin/links/new" className="card bg-base-100 shadow-sm hover:shadow">
          <div className="card-body">
            <Link2 className="text-primary" />
            <h2 className="card-title text-base">Quick Add Link</h2>
            <p className="text-sm opacity-70">Paste a store URL, attach it to a product, save the offer.</p>
          </div>
        </Link>
        <Link href="/admin/products" className="card bg-base-100 shadow-sm hover:shadow">
          <div className="card-body">
            <Package className="text-primary" />
            <h2 className="card-title text-base">Products</h2>
            <p className="text-sm opacity-70">Browse, edit and publish products.</p>
          </div>
        </Link>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useAuth } from '../../lib/auth-context';
import { adminApi } from '../../lib/api';
import { Package, ArrowRight } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function AdminDashboard() {
  const { user } = useAuth();
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => { if (user && user.role === 'admin') fetchDashboardData(); }, [user]);

  const fetchDashboardData = async () => {
    try {
      const products = (await adminApi.getProducts()) as unknown;
      setTotalProducts(Array.isArray(products) ? products.length : 0);
    } catch (error) { console.error('Failed to fetch dashboard data:', error); }
    finally { setLoading(false); }
  };

  if (!user || user.role !== 'admin') {
    return <div className="min-h-screen flex items-center justify-center"><div className="text-center"><div className="text-6xl mb-4">🚫</div><h2 className="text-2xl font-bold text-white mb-2">Access Denied</h2><p className="text-[#64748b]">You don&apos;t have permission to access this page.</p></div></div>;
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="spinner" /></div>;

  return (
    <div className="min-h-screen py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Admin Dashboard</h1>
            <p className="text-sm text-[#64748b] mt-1">Manage Sanavia products</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-[#64748b]">Welcome back,</p>
            <p className="font-semibold text-white text-sm">{user?.firstName} {user?.lastName}</p>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 gap-6 mb-6">
          {/* Management */}
          <div className="glass-card p-6">
            <h2 className="text-lg font-bold text-white mb-4">Management</h2>
            <div className="space-y-3">
              {[
                { href: '/admin/products', icon: <Package size={20} />, title: 'Manage Products', desc: 'Review and moderate products', value: totalProducts, color: 'text-purple-400' },
              ].map((item) => (
                <Link key={item.href} href={item.href} className="flex items-center justify-between p-4 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:border-[#7c3aed]/30 hover:bg-white/[0.04] transition-all group">
                  <div className="flex items-center gap-3">
                    <span className={item.color}>{item.icon}</span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                      <p className="text-xs text-[#64748b]">{item.desc}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold gradient-text">{item.value}</span>
                    <ArrowRight size={14} className="text-[#64748b] group-hover:text-[#c084fc] transition-colors" />
                  </div>
                </Link>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

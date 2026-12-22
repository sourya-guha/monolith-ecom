'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import Link from 'next/link';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close mobile menu on route change via link click
  const closeMobile = () => setMobileOpen(false);

  const navLinks = () => [
    { href: '/', label: 'Home', icon: undefined as React.ReactNode },
  ];

  return (
    <>
      <motion.nav
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-[#0a0a0f]/80 backdrop-blur-2xl border-b border-white/[0.06] shadow-2xl shadow-black/20'
            : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 lg:h-18">
            {/* Logo */}
            <Link
              href="/"
              className="flex items-center gap-2 group"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#7c3aed] to-[#4f46e5] flex items-center justify-center shadow-lg shadow-purple-500/20">
                <span className="text-white font-bold text-sm">X</span>
              </div>
              <span className="text-lg font-bold tracking-tight gradient-text group-hover:opacity-80 transition-opacity">
                PROJECT-X
              </span>
            </Link>

            {/* Desktop Nav Links */}
            <div className="hidden lg:flex items-center gap-1">
              {navLinks().map(({ href, label, icon }) => (
                <Link
                  key={href + label}
                  href={href}
                  className="relative px-3.5 py-2 text-sm font-medium text-[#94a3b8] hover:text-white transition-colors duration-200 rounded-lg hover:bg-white/[0.05] flex items-center gap-1.5"
                >
                  {icon}
                  {label}
                </Link>
              ))}

            </div>

            {/* Mobile Menu Button */}
            <div className="flex lg:hidden items-center gap-2">
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="p-2 rounded-lg text-[#94a3b8] hover:text-white hover:bg-white/[0.05] transition-all"
                aria-label="Toggle menu"
              >
                {mobileOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>
      </motion.nav>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeMobile}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            />

            {/* Drawer */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed top-0 right-0 z-50 h-full w-72 bg-[#12121a]/95 backdrop-blur-2xl border-l border-white/[0.06] p-6 lg:hidden"
            >
              <div className="flex justify-between items-center mb-8">
                <span className="text-lg font-bold gradient-text">Menu</span>
                <button
                  onClick={closeMobile}
                  className="p-2 rounded-lg text-[#94a3b8] hover:text-white hover:bg-white/[0.05] transition-all"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex flex-col gap-1">
                {navLinks().map(({ href, label, icon }) => (
                  <Link
                    key={href + label}
                    href={href}
                    onClick={closeMobile}
                    className="flex items-center gap-3 px-4 py-3 text-[#94a3b8] hover:text-white hover:bg-white/[0.05] rounded-xl transition-all text-sm font-medium"
                  >
                    {icon}
                    {label}
                  </Link>
                ))}

              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
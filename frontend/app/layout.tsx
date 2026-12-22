import './globals.css';
import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Inter, Outfit } from 'next/font/google';
import { SITE_NAME, SITE_URL } from './lib/site';
import { Footer } from "./components/Footer";
import Header from "./components/Header";
import ToasterProvider from "./components/ToasterProvider";

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });

const DESCRIPTION =
  'Compare health and wellness products in India: supplements, home health devices and fitness gear, scored and priced across trusted stores.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Sanavia — the healthy way to choose',
    template: '%s · Sanavia',
  },
  description: DESCRIPTION,
  openGraph: { type: 'website', siteName: SITE_NAME, locale: 'en_IN', title: 'Sanavia — the healthy way to choose', description: DESCRIPTION, url: '/' },
  twitter: { card: 'summary_large_image', title: 'Sanavia — the healthy way to choose', description: DESCRIPTION },
  other: {
    'cuelinks-verification': 'VERIFY-CL-J2JSQQ2S',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={`${inter.variable} ${outfit.variable}`}>
      <body className="bg-cream text-ink antialiased">
        <ToasterProvider>
          <Header />
          <main className="min-h-screen">{children}</main>
          <Footer />
        </ToasterProvider>
      </body>
    </html>
  );
}
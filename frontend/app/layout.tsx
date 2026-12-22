import './globals.css';
import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Footer } from "./components/Footer";
import Header from "./components/Header";
import ToasterProvider from "./components/ToasterProvider";

export const metadata: Metadata = {
  title: {
    default: 'Sanavia — the healthy way to choose',
    template: '%s · Sanavia',
  },
  description:
    'Compare health and wellness products in India: supplements, home health devices and fitness gear, scored and priced across trusted stores.',
  other: {
    'cuelinks-verification': 'VERIFY-CL-J2JSQQ2S',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Outfit:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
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
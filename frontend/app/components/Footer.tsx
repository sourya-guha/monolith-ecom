import Link from 'next/link';
import Logo from './Logo';
import { getNavTree } from '../lib/categories';

const LEGAL = [
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Disclosure', href: '/disclosure' },
  { label: 'Editorial policy', href: '/editorial-policy' },
];

export async function Footer() {
  // Footer lists the visible groups (FR-47); types without a group only on databases not seeded with the tree.
  const tree = await getNavTree();
  const categories = [...tree.groups.filter((g) => g.tier !== 2), ...tree.ungrouped];
  return (
    <footer className="mt-20 bg-teal-deep text-cream">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
        <div>
          <span className="inline-block rounded-xl bg-cream px-3 py-2"><Logo /></span>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-cream/80">
            Sanavia, the healthy way to choose. We compare health and wellness products in India.
          </p>
        </div>
        <nav aria-label="Categories">
          <h2 className="font-heading text-base font-semibold text-cream">Categories</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {categories.map((c) => (
              <li key={c.slug}><Link href={`/c/${c.slug}`} className="text-cream/80 hover:text-white hover:underline">{c.name}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="About Sanavia">
          <h2 className="font-heading text-base font-semibold text-cream">Sanavia</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {LEGAL.map((l) => (
              <li key={l.href}><Link href={l.href} className="text-cream/80 hover:text-white hover:underline">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-cream/15">
        <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-xs leading-relaxed text-cream/80 sm:px-6">
          <p>Sanavia earns a commission when you buy through links on this site, at no extra cost to you.</p>
          <p>Information on Sanavia is for general guidance and is not medical advice. Consult a doctor for medical decisions.</p>
          <p>© {new Date().getFullYear()} Sanavia</p>
        </div>
      </div>
    </footer>
  );
}

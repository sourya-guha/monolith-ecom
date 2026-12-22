// TODO(T7 launch): remove this /dev/components page before launch.
import type { Metadata } from 'next';
import Breadcrumbs from '../../components/Breadcrumbs';
import { Chip, ChipLink, ChipRow } from '../../components/Chips';
import Disclaimer from '../../components/Disclaimer';
import OfferTable from '../../components/OfferTable';
import ProductCard from '../../components/ProductCard';
import ScoreBadge from '../../components/ScoreBadge';
import ValueMetricChip from '../../components/ValueMetricChip';
import Logo from '../../components/Logo';
import type { OfferData, ProductCardData } from '../../lib/types';

export const metadata: Metadata = { title: 'Components', robots: { index: false, follow: false } };

const card = (over: Partial<ProductCardData>): ProductCardData => ({
  id: 'p1', title: 'Whey Protein Isolate 1 kg, Chocolate', slug: 'whey-isolate-1kg', brand: 'Example Nutrition',
  image: null, category: { name: 'Protein powders', slug: 'protein-powder' }, sanaviaScore: 86,
  keySpecs: [
    { key: 'protein', label: 'Protein/serving', unit: 'g', value: 25 },
    { key: 'servings', label: 'Servings', value: 33 },
    { key: 'cert', label: 'Lab tested', value: 'Yes' },
  ],
  valueMetric: 2.9, valueMetricLabel: 'per g protein', lowestPrice: 2499, offerCount: 3, mrp: 3499,
  store: { name: 'Amazon', slug: 'amazon' }, goUrl: '/go/000000000000000000000001', ...over,
});

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const offers: OfferData[] = [
  { id: '000000000000000000000002', store: { name: 'Flipkart', slug: 'flipkart' }, price: 2599, mrp: 3499, inStock: true, lastCheckedAt: ago(5), discountPct: 26, goUrl: '/go/000000000000000000000002', isLowest: false },
  { id: '000000000000000000000001', store: { name: 'Amazon', slug: 'amazon' }, price: 2499, mrp: 3499, inStock: true, lastCheckedAt: ago(2), discountPct: 29, goUrl: '/go/000000000000000000000001', isLowest: true },
  { id: '000000000000000000000003', store: { name: 'Myprotein', slug: 'myprotein' }, price: 2899, mrp: null, inStock: false, lastCheckedAt: ago(30), discountPct: null, goUrl: '/go/000000000000000000000003', isLowest: false },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function DevComponents() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Component gallery</h1>
      <Section title="Logo"><Logo href={null} /></Section>
      <Section title="ScoreBadge">
        <div className="flex gap-4"><ScoreBadge score={92} /><ScoreBadge score={64} /><ScoreBadge score={31} /><ScoreBadge score={75} size={80} /></div>
      </Section>
      <Section title="ValueMetricChip"><ValueMetricChip value={2.9} label="per g protein" /></Section>
      <Section title="Chips">
        <ChipRow><Chip selected>Under ₹2,000</Chip><Chip>₹2,000–5,000</Chip><ChipLink href="/products">Link chip</ChipLink><ChipLink href="/products" selected>Active link</ChipLink></ChipRow>
      </Section>
      <Section title="Breadcrumbs"><Breadcrumbs items={[{ label: 'Protein powders', href: '/c/protein-powder' }, { label: 'Whey Isolate' }]} /></Section>
      <Section title="Disclaimer">
        <div className="space-y-3"><Disclaimer /><Disclaimer variant="supplement" /><Disclaimer variant="device" /></div>
      </Section>
      <Section title="ProductCard">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <ProductCard product={card({})} />
          <ProductCard product={card({ id: 'p2', slug: 'bp-monitor', title: 'Digital BP Monitor', sanaviaScore: 58, valueMetric: null, lowestPrice: 1499, mrp: null })} />
          <ProductCard product={card({ id: 'p3', slug: 'x', title: 'No price yet', sanaviaScore: 38, lowestPrice: null, store: null, goUrl: null, keySpecs: [] })} />
        </div>
      </Section>
      <Section title="OfferTable"><OfferTable offers={offers} /></Section>
    </div>
  );
}

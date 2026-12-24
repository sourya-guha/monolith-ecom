// Shapes returned by backend/controllers/public/catalog.controller.js

export interface KeySpec { key: string; label: string; unit?: string; value: string | number | boolean }
export interface StoreRef { name: string; slug: string; logo?: string | null }

export interface ProductCardData {
  id: string;
  title: string;
  slug: string;
  brand?: string;
  image: string | null;
  category: { name: string; slug: string } | null;
  sanaviaScore: number | null;
  keySpecs: KeySpec[];
  valueMetric: number | null;
  valueMetricLabel: string | null;
  lowestPrice: number | null;
  offerCount: number;
  mrp: number | null;
  store: StoreRef | null;
  /** Relative path `/go/<offerId>` */
  goUrl: string | null;
  /** FR-37: set only when a badge applies. */
  priceBadge?: PriceBadgeData | null;
}

/** Honest price badges (FR-37), computed by the API from price history. Never MRP-based. */
export interface PriceBadgeData {
  lowest90d: boolean;
  belowAvg30dPct: number | null;
  belowAvg30dAmount: number | null;
}

export interface OfferData {
  id: string;
  store: StoreRef;
  price: number;
  mrp: number | null;
  inStock: boolean;
  lastCheckedAt: string | null;
  discountPct: number | null;
  goUrl: string;
  isLowest: boolean;
}

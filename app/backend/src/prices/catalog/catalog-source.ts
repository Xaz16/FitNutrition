import type { Pack } from './pack.js';

export interface Nutrition {
  kcal: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
}

export interface CatalogProduct {
  externalId: string;
  title: string;
  brand: string | null;
  category: string;
  categoryCodes: string[];
  url: string;
  imageUrl: string | null;
  packLabel: string | null;
  weightedPack: Pack | null;
  priceRub: number;
  oldPriceRub: number | null;
  discountUntil: string | null;
  stockQty: number;
  rating: number | null;
}

export interface ProductDetails {
  netGrams: number | null;
  nutrition: Nutrition;
}

export interface CatalogOutlet {
  chainCode: string;
  city: string;
  store: string;
}

export interface CatalogSource {
  readonly categories: readonly string[];
  outlet(): Promise<CatalogOutlet>;
  category(code: string): Promise<CatalogProduct[]>;
  details(product: Pick<CatalogProduct, 'externalId' | 'url'>): Promise<ProductDetails>;
}

export class SourceBlockedError extends Error {}

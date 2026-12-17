import { z } from 'zod';
import {
  SourceBlockedError,
  type CatalogOutlet,
  type CatalogProduct,
  type CatalogSource,
  type ProductDetails,
} from './catalog-source.js';
import { rulesFor, type IngredientRule } from './ingredient-rules.js';
import { matchIngredient, type CatalogIngredient } from './match-ingredient.js';

const DETAILED_PER_INGREDIENT = 5;

const nullableNumber = z.number().nullable();
const unit = z.enum(['G', 'ML', 'PCS']);
export const catalogSnapshotSchema = z.object({
  outlet: z.object({ chainCode: z.string().min(1), city: z.string().min(1), store: z.string().min(1) }),
  observedAt: z.iso.datetime(),
  failedCategories: z.number().int().nonnegative(),
  products: z
    .array(
      z.object({
        externalId: z.string().min(1),
        title: z.string().min(1),
        brand: z.string().nullable(),
        category: z.string(),
        categoryCodes: z.array(z.string()),
        url: z.url({ protocol: /^https$/ }),
        imageUrl: z.url({ protocol: /^https$/ }).nullable(),
        packLabel: z.string().nullable(),
        weightedPack: z.object({ size: z.number().positive(), unit }).nullable(),
        priceRub: z.number().positive(),
        oldPriceRub: nullableNumber,
        discountUntil: z.iso.date().nullable(),
        stockQty: z.number().positive(),
        rating: nullableNumber,
        details: z
          .object({
            netGrams: nullableNumber,
            nutrition: z.object({ kcal: nullableNumber, protein: nullableNumber, fat: nullableNumber, carbs: nullableNumber }),
          })
          .nullable(),
      }),
    )
    .min(1),
});

export interface CatalogSnapshot {
  outlet: CatalogOutlet;
  observedAt: string;
  failedCategories: number;
  products: (CatalogProduct & { details: ProductDetails | null })[];
}

function productsWorthDetailing(
  products: CatalogProduct[],
  ingredients: CatalogIngredient[],
  rules: Record<string, IngredientRule>,
  known: ReadonlySet<string>,
) {
  const conflicting: CatalogProduct[] = [];
  const comparable = new Map<number, { product: CatalogProduct; unitPrice: number }[]>();
  for (const product of products) {
    const match = matchIngredient(product, ingredients, rules);
    if (!match) continue;
    if (match.pack.kind === 'conflict') conflicting.push(product);
    if (match.pack.kind !== 'known') continue;
    const group = comparable.get(match.ingredient.id) ?? [];
    group.push({ product, unitPrice: product.priceRub / match.pack.pack.size });
    comparable.set(match.ingredient.id, group);
  }
  const cheapest = [...comparable.values()].flatMap((group) =>
    group
      .sort((a, b) => a.unitPrice - b.unitPrice)
      .slice(0, DETAILED_PER_INGREDIENT)
      .map((g) => g.product),
  );
  return [...conflicting, ...cheapest.filter((p) => !known.has(p.externalId))];
}

export async function collectCatalog(
  source: CatalogSource,
  ingredients: CatalogIngredient[],
  known: ReadonlySet<string> = new Set(),
): Promise<CatalogSnapshot> {
  const outlet = await source.outlet();
  const observedAt = new Date().toISOString();
  const products = new Map<string, CatalogProduct>();
  let failedCategories = 0;
  for (const code of source.categories) {
    try {
      for (const product of await source.category(code)) products.set(product.externalId, product);
    } catch (error) {
      if (error instanceof SourceBlockedError) throw error;
      failedCategories++;
    }
  }
  const details = new Map<string, ProductDetails>();
  for (const product of productsWorthDetailing([...products.values()], ingredients, rulesFor(outlet.chainCode), known)) {
    try {
      details.set(product.externalId, await source.details(product));
    } catch (error) {
      if (error instanceof SourceBlockedError) break;
    }
  }
  return {
    outlet,
    observedAt,
    failedCategories,
    products: [...products.values()].map((p) => ({ ...p, details: details.get(p.externalId) ?? null })),
  };
}

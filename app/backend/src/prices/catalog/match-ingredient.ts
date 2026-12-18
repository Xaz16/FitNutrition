import type { Unit } from '../../domain/shopping-list.js';
import type { CatalogProduct } from './catalog-source.js';
import type { IngredientRule } from './ingredient-rules.js';
import { packInUnit, resolvePack, type PackResolution } from './pack.js';

export interface CatalogIngredient {
  id: number;
  name: string;
  baseUnit: Unit;
}

export interface IngredientMatch {
  ingredient: CatalogIngredient;
  pack: PackResolution;
}

export function matchIngredient(
  product: CatalogProduct,
  ingredients: CatalogIngredient[],
  rules: Record<string, IngredientRule>,
): IngredientMatch | null {
  for (const ingredient of ingredients) {
    const rule = rules[ingredient.name];
    if (!rule?.categories.some((code) => product.categoryCodes.includes(code))) continue;
    if (!rule.include.test(product.title) || rule.exclude?.test(product.title)) continue;
    if (product.weightedPack) {
      const pack = packInUnit(product.weightedPack, ingredient.baseUnit, rule.gramsPerMl);
      return { ingredient, pack: pack ? { kind: 'known', pack } : { kind: 'unknown' } };
    }
    const pack = resolvePack(product.title, product.packLabel, ingredient.baseUnit, rule.gramsPerMl);
    if (pack.kind === 'known' && pack.pack.size < (rule.minPackSize ?? 0)) continue;
    return { ingredient, pack };
  }
  return null;
}

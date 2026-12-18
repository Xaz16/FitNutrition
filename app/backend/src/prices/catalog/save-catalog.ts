import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { catalogSnapshotSchema, type CatalogSnapshot } from './catalog-snapshot.js';
import { rulesFor } from './ingredient-rules.js';
import { matchIngredient, type CatalogIngredient, type IngredientMatch } from './match-ingredient.js';
import type { Pack } from './pack.js';

const CHUNK = 500;

function packOf(match: IngredientMatch | null, weightedPack: Pack | null, netGrams: number | null): Pack | null {
  if (match?.pack.kind === 'known') return match.pack.pack;
  if (match?.pack.kind === 'conflict' && match.ingredient.baseUnit === 'G' && netGrams) return { size: netGrams, unit: 'G' };
  return match ? null : weightedPack;
}

export async function loadCatalogIngredients(prisma: PrismaClient): Promise<CatalogIngredient[]> {
  return prisma.ingredient.findMany({ select: { id: true, name: true, baseUnit: true } });
}

export async function saveCatalog(prisma: PrismaClient, input: CatalogSnapshot) {
  const snapshot = catalogSnapshotSchema.parse(input);
  const priceUpdatedAt = new Date(snapshot.observedAt);
  if (priceUpdatedAt.getTime() > Date.now() + 60_000) throw new Error('Дата цены находится в будущем');
  const { outlet } = snapshot;
  const scope = { chainCode: outlet.chainCode, city: outlet.city };
  const ingredients = await loadCatalogIngredients(prisma);
  const rules = rulesFor(outlet.chainCode);

  return prisma.$transaction(
    async (tx) => {
      const previous = new Map((await tx.storeProduct.findMany({ where: scope })).map((row) => [row.externalId, row]));
      if ([...previous.values()].some((row) => row.priceUpdatedAt > priceUpdatedAt)) {
        throw new Error('Снимок старее уже сохранённых цен');
      }
      const rows = snapshot.products.map((p): Prisma.StoreProductCreateManyInput => {
        const match = matchIngredient(p, ingredients, rules);
        const pack = packOf(match, p.weightedPack, p.details?.netGrams ?? null);
        const old = previous.get(p.externalId);
        return {
          ...outlet,
          externalId: p.externalId,
          title: p.title,
          brand: p.brand,
          category: p.category,
          categoryCodes: p.categoryCodes,
          url: p.url,
          imageUrl: p.imageUrl,
          packSize: pack?.size ?? null,
          packUnit: pack?.unit ?? null,
          weighted: p.weightedPack !== null,
          priceRub: p.priceRub,
          oldPriceRub: p.oldPriceRub,
          discountUntil: p.discountUntil ? new Date(p.discountUntil) : null,
          stockQty: p.stockQty,
          inStock: p.stockQty > 0,
          rating: p.rating,
          kcalPer100: p.details ? p.details.nutrition.kcal : old?.kcalPer100,
          proteinPer100: p.details ? p.details.nutrition.protein : old?.proteinPer100,
          fatPer100: p.details ? p.details.nutrition.fat : old?.fatPer100,
          carbsPer100: p.details ? p.details.nutrition.carbs : old?.carbsPer100,
          detailsAt: p.details ? priceUpdatedAt : old?.detailsAt,
          priceUpdatedAt,
          ingredientId: match && pack ? match.ingredient.id : null,
        };
      });
      const seen = rows.map((row) => row.externalId);
      if (snapshot.failedCategories === 0) {
        await tx.storeProduct.updateMany({ where: { ...scope, externalId: { notIn: seen } }, data: { inStock: false } });
      }
      await tx.storeProduct.deleteMany({ where: { ...scope, externalId: { in: seen } } });
      for (let i = 0; i < rows.length; i += CHUNK) await tx.storeProduct.createMany({ data: rows.slice(i, i + CHUNK) });
      const covered = new Set(rows.map((row) => row.ingredientId).filter((id) => id !== null));
      return {
        products: rows.length,
        ingredients: covered.size,
        failedCategories: snapshot.failedCategories,
        uncovered: ingredients.filter((i) => !covered.has(i.id)).map((i) => i.name),
      };
    },
    { timeout: 60_000 },
  );
}

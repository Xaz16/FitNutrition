import { num, numOrNull } from '../../common/decimal.js';
import type { PrismaClient } from '../../generated/prisma/client.js';

const PAGE_SIZE = 30;

export interface CatalogSearch {
  city: string;
  search?: string;
  chainCode?: string;
  ingredientId?: number;
  page: number;
}

export async function searchCatalog(prisma: PrismaClient, { city, search, chainCode, ingredientId, page }: CatalogSearch) {
  const where = {
    city,
    inStock: true,
    ...(chainCode && { chainCode }),
    ...(ingredientId && { ingredientId }),
    ...(search && { title: { contains: search, mode: 'insensitive' as const } }),
  };
  const [total, rows] = await Promise.all([
    prisma.storeProduct.count({ where }),
    prisma.storeProduct.findMany({
      where,
      include: { chain: true, ingredient: true },
      orderBy: [{ priceRub: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return {
    total,
    page,
    pages: Math.ceil(total / PAGE_SIZE),
    items: rows.map((row) => ({
      id: row.id,
      externalId: row.externalId,
      chain: row.chain.name,
      store: row.store,
      title: row.title,
      brand: row.brand,
      category: row.category,
      ingredient: row.ingredient?.name ?? null,
      url: row.url,
      imageUrl: row.imageUrl,
      packSize: numOrNull(row.packSize),
      unit: row.packUnit,
      weighted: row.weighted,
      priceRub: num(row.priceRub),
      regularPriceRub: numOrNull(row.oldPriceRub),
      discountUntil: row.discountUntil,
      stockQty: num(row.stockQty),
      rating: numOrNull(row.rating),
      nutrition: {
        kcal: numOrNull(row.kcalPer100),
        protein: numOrNull(row.proteinPer100),
        fat: numOrNull(row.fatPer100),
        carbs: numOrNull(row.carbsPer100),
      },
      updated: row.priceUpdatedAt,
    })),
  };
}

import { num, numOrNull } from '../../common/decimal.js';
import type { ChainOffer, OfferSource } from '../../domain/basket.js';
import type { PrismaClient } from '../../generated/prisma/client.js';

export async function catalogOffers(
  prisma: PrismaClient,
  city: string,
  ingredientIds: number[],
): Promise<(ChainOffer & { source: OfferSource })[]> {
  const rows = await prisma.storeProduct.findMany({ where: { city, ingredientId: { in: ingredientIds } } });
  return rows.flatMap((row) =>
    row.ingredientId === null || row.packSize === null || row.packUnit === null
      ? []
      : [
          {
            chainCode: row.chainCode,
            externalId: row.externalId,
            ingredientId: row.ingredientId,
            title: row.title,
            packSize: num(row.packSize),
            packUnit: row.packUnit,
            priceRub: num(row.priceRub),
            inStock: row.inStock,
            priceUpdatedAt: row.priceUpdatedAt,
            ...(!row.weighted && { availablePacks: Math.floor(num(row.stockQty)) }),
            source: {
              store: row.store,
              url: row.url,
              regularPriceRub: numOrNull(row.oldPriceRub),
              discountUntil: row.discountUntil,
            },
          },
        ],
  );
}

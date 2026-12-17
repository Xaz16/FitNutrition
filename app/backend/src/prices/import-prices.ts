import type { PrismaClient } from '../generated/prisma/client.js';
import type { PriceProvider } from './price-provider.js';

export async function importPrices(prisma: PrismaClient, provider: PriceProvider) {
  const snapshot = await provider.load();
  const observedAt = new Date(snapshot.observedAt);
  // A feed is committed atomically. Failures leave earlier prices and dates intact.
  return prisma.$transaction(
    async (tx) => {
      const chain = await tx.retailChain.findUnique({ where: { code: snapshot.chainCode } });
      if (!chain) throw new Error('Неизвестная торговая сеть');
      const ids = snapshot.offers.map((offer) => offer.ingredientId);
      const ingredients = await tx.ingredient.findMany({ where: { id: { in: ids } } });
      if (ingredients.length !== ids.length) throw new Error('Снимок ссылается на неизвестный ингредиент');
      const units = new Map(ingredients.map((i) => [i.id, i.baseUnit]));
      if (
        snapshot.offers.some(
          (o) => o.packUnit !== units.get(o.ingredientId) || (o.packUnit === 'PCS' && !Number.isInteger(o.packSize)),
        )
      )
        throw new Error('Проверьте единицы упаковки');
      const previous = await tx.product.findMany({
        where: { chainCode: snapshot.chainCode, city: snapshot.city, sourceKind: 'external' },
      });
      if (previous.some((p) => p.sourceKind === 'external' && p.store !== snapshot.store))
        throw new Error('В этом городе уже выбран другой магазин сети');
      if (
        previous.some((row) => ids.includes(row.ingredientId) && row.sourceKind !== 'demo' && row.priceUpdatedAt > observedAt)
      ) {
        throw new Error('Снимок старее уже сохранённых цен');
      }
      for (const offer of snapshot.offers) {
        const { ingredientId, externalId, ...values } = offer;
        const data = {
          ...values,
          externalId,
          sourceKind: 'external',
          sourceUrl: snapshot.sourceUrl,
          store: snapshot.store,
          priceUpdatedAt: observedAt,
        };
        await tx.product.upsert({
          where: {
            chainCode_ingredientId_city_sourceKind: {
              chainCode: snapshot.chainCode,
              ingredientId,
              city: snapshot.city,
              sourceKind: 'external',
            },
          },
          create: { chainCode: snapshot.chainCode, ingredientId, city: snapshot.city, ...data },
          update: data,
        });
      }
      return { chainCode: snapshot.chainCode, city: snapshot.city, count: ids.length, observedAt };
    },
    { isolationLevel: 'Serializable', timeout: 30000 },
  );
}

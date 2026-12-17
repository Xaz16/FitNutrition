process.env.PRICE_AUTO_REFRESH = '0';
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { catalogOffers } from '../src/prices/catalog/catalog-offers.js';
import type { CatalogSnapshot } from '../src/prices/catalog/catalog-snapshot.js';
import { saveCatalog } from '../src/prices/catalog/save-catalog.js';
import { searchCatalog } from '../src/prices/catalog/search-catalog.js';

describe('store catalog in Postgres', () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const city = `e2e-catalog-${Date.now()}`;
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
  const product = (
    externalId: string,
    title: string,
    priceRub: number,
    code = 'grechka',
  ): CatalogSnapshot['products'][number] => ({
    externalId,
    title,
    brand: null,
    category: 'Гречка',
    categoryCodes: [code],
    url: `https://www.auchan.ru/product/item-${externalId}/`,
    imageUrl: null,
    packLabel: null,
    weightedPack: null,
    priceRub,
    oldPriceRub: null,
    discountUntil: null,
    stockQty: 5,
    rating: null,
    details: null,
  });
  const snapshot = (observedAt: string, products: CatalogSnapshot['products'], failedCategories = 0): CatalogSnapshot => ({
    outlet: { chainCode: 'auchan', city, store: 'Тестовый Ашан' },
    observedAt,
    failedCategories,
    products,
  });
  const nutrition = { kcal: 330, protein: 12.6, fat: 3.3, carbs: 62.1 };
  const row = (externalId: string) => prisma.storeProduct.findFirstOrThrow({ where: { city, externalId } });

  beforeAll(async () => {
    await saveCatalog(
      prisma,
      snapshot(at(60), [
        { ...product('1', 'Крупа гречневая, 900 г', 90), details: { netGrams: 900, nutrition } },
        product('2', 'Крупа гречневая, 1 кг', 60),
        product('3', 'Паштет, 100 г', 50, 'pashtet'),
      ]),
    );
  });
  afterAll(async () => {
    await prisma.storeProduct.deleteMany({ where: { city } });
    await prisma.$disconnect();
  });

  it('links matching products to the ingredient and keeps the rest searchable', async () => {
    const buckwheat = await prisma.ingredient.findFirstOrThrow({ where: { name: 'Гречка' } });
    expect((await catalogOffers(prisma, city, [buckwheat.id])).map((o) => o.priceRub).sort()).toEqual([60, 90]);
    const found = await searchCatalog(prisma, { city, search: 'ПАШТЕТ', page: 1 });
    expect(found).toMatchObject({ total: 1, items: [{ title: 'Паштет, 100 г', ingredient: null }] });
  });

  it('updates prices, keeps nutrition and hides products that disappeared', async () => {
    await saveCatalog(prisma, snapshot(at(30), [product('1', 'Крупа гречневая, 900 г', 85)]));
    const updated = await row('1');
    expect(Number(updated.priceRub)).toBe(85);
    expect(Number(updated.kcalPer100)).toBe(330);
    const gone = await row('2');
    expect(gone.inStock).toBe(false);
    expect(Number(gone.priceRub)).toBe(60);
  });

  it('leaves unseen products untouched after a partial refresh', async () => {
    await saveCatalog(prisma, snapshot(at(20), [product('2', 'Крупа гречневая, 1 кг', 61)], 1));
    expect((await row('1')).inStock).toBe(true);
    expect((await row('2')).inStock).toBe(true);
  });

  it('rejects a snapshot older than the saved prices', async () => {
    await expect(saveCatalog(prisma, snapshot(at(600), [product('1', 'Крупа гречневая, 900 г', 1)]))).rejects.toThrow('старее');
    expect(Number((await row('1')).priceRub)).toBe(85);
  });
});

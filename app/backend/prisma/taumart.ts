import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { pages, site, outlet } from '../src/prices/taumart.js';
import { PriceProvider, type PriceSnapshot } from '../src/prices/price-provider.js';
import { importPrices } from '../src/prices/import-prices.js';
class Bundle extends PriceProvider {
  constructor(
    private page: string,
    private ids: Map<string, number>,
  ) {
    super();
  }
  protected async read() {
    const data = JSON.parse(await readFile('prisma/prices/taumart/' + this.page.split('/').pop() + '.json', 'utf8'));
    if (
      data.sourceUrl !== site + this.page + '/' ||
      data.chainCode !== 'taumart' ||
      data.city !== 'Ижевск' ||
      data.store !== outlet
    )
      throw Error('Источник не совпадает');
    return {
      ...data,
      offers: data.offers.map((o: PriceSnapshot['offers'][number] & { ingredient: string }) => {
        if (pages[this.page][o.externalId]?.[0] !== o.ingredient) throw Error('Неверная привязка товара');
        return { ...o, ingredientId: this.ids.get(o.ingredient) };
      }),
    };
  }
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const ids = new Map((await db.ingredient.findMany()).map((i) => [i.name, i.id]));
  for (const page of Object.keys(pages)) {
    try {
      const result = await importPrices(db, new Bundle(page, ids));
      console.log(page, result.count);
    } catch (e) {
      console.warn(page, e instanceof Error ? e.message.split('\n')[0] : 'Ошибка');
      process.exitCode = 1;
    }
  }
} finally {
  await db.$disconnect();
}

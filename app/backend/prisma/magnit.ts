import 'dotenv/config';
import { writeFile, mkdir, rename } from 'node:fs/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { catalog, MagnitProvider, type Item } from '../src/prices/magnit.js';
import { importPrices } from '../src/prices/import-prices.js';
import { PriceProvider } from '../src/prices/price-provider.js';
import { readFile } from 'node:fs/promises';
class SavedProduct extends PriceProvider {
  constructor(
    private file: string,
    private id: number,
    private name: Item,
  ) {
    super();
  }
  protected async read() {
    const { offer, ingredient, ...info } = JSON.parse(await readFile(this.file, 'utf8'));
    if (
      ingredient !== this.name ||
      offer.externalId !== catalog[this.name] ||
      info.chainCode !== 'magnit' ||
      info.city !== 'Ижевск'
    )
      throw new Error('Несовпадение товара');
    return { ...info, offers: [{ ...offer, ingredientId: this.id }] };
  }
}

const dir = 'prisma/prices/izhevsk';
const download = process.argv.includes('--download');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
let count = 0;
try {
  if (download) await mkdir(dir, { recursive: true });
  for (const item of Object.keys(catalog) as Item[]) {
    const file = dir + '/' + catalog[item] + '.json';
    try {
      if (
        download &&
        process.argv.includes('--missing') &&
        (await readFile(file).then(
          () => true,
          () => false,
        ))
      ) {
        count++;
        continue;
      }
      if (download) {
        const { offers, ...info } = await new MagnitProvider(item, 1).load();
        const { ingredientId: _, ...offer } = offers[0];
        await writeFile(file + '.tmp', JSON.stringify({ ...info, ingredient: item, offer }, null, 2) + '\n');
        await rename(file + '.tmp', file);
        console.log(item, offer.packSize, 'г', offer.priceRub, 'руб.', offer.inStock);
      } else {
        const ingredient = await db.ingredient.findUniqueOrThrow({ where: { name: item } });
        await importPrices(db, new SavedProduct(file, ingredient.id, item));
        console.log(item, 'OK');
      }
      count++;
    } catch (error) {
      const reason = error instanceof Error ? error.message.split('\n')[0] : 'Ошибка';
      console.warn(item, reason);
      if (reason === 'HTTP 429' || reason === 'HTTP 403') break;
    }
    if (download) await new Promise((r) => setTimeout(r, 900));
  }
  console.log('Обработано:', count, 'из', Object.keys(catalog).length);
  if (count !== Object.keys(catalog).length) process.exitCode = 1;
} finally {
  await db.$disconnect();
}

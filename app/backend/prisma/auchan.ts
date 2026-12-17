import 'dotenv/config';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { AuchanSource } from '../src/prices/catalog/auchan-source.js';
import { collectCatalog } from '../src/prices/catalog/catalog-snapshot.js';
import { loadCatalogIngredients, saveCatalog } from '../src/prices/catalog/save-catalog.js';

const file = 'prisma/prices/auchan-izhevsk.json';
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  if (process.argv.includes('--download')) {
    const snapshot = await collectCatalog(new AuchanSource(), await loadCatalogIngredients(prisma));
    if (snapshot.failedCategories) throw new Error(`Не получено категорий: ${snapshot.failedCategories}`);
    const products = snapshot.products.map((p) => JSON.stringify(p)).join(',\n');
    const { products: _, ...head } = snapshot;
    await writeFile(`${file}.tmp`, `${JSON.stringify(head).slice(0, -1)},"products":[\n${products}\n]}\n`);
    await rename(`${file}.tmp`, file);
    console.log('Сохранено в файл:', snapshot.products.length);
  } else {
    console.log(await saveCatalog(prisma, JSON.parse(await readFile(file, 'utf8'))));
  }
} catch (error) {
  console.error('Обновление отклонено, прежние цены сохранены.', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

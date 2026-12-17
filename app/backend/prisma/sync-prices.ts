import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { FilePriceProvider, HttpPriceProvider } from '../src/prices/price-provider.js';
import { importPrices } from '../src/prices/import-prices.js';

const file = process.argv[2];
const url = process.env.PRICE_FEED_URL;
if (!file && !url) throw new Error('Укажите путь к JSON-снимку или PRICE_FEED_URL');
const provider = file ? new FilePriceProvider(file) : new HttpPriceProvider(url!, process.env.PRICE_FEED_TOKEN);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  console.log(await importPrices(prisma, provider));
} catch {
  console.error('Обновление цен отклонено. Проверьте конфигурацию и формат снимка. Предыдущие цены сохранены.');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

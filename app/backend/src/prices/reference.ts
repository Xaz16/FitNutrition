import { z } from 'zod';
import { readFile } from 'node:fs/promises';

const reference = z.object({
  chain: z.enum(['Ашан', 'Пятёрочка', 'Перекрёсток']),
  ingredient: z.string().min(1),
  title: z.string().min(1),
  size: z.number().positive(),
  unit: z.enum(['G', 'ML', 'PCS']),
  priceRub: z.number().positive().max(999999),
  url: z.url().refine((s) => /^https:\/\/(www\.auchan\.ru|5ka\.ru|www\.perekrestok\.ru)\/product\/[a-zA-Z0-9_-]+\/?$/.test(s)),
  observed: z.iso.date(),
  source: z.enum(['JSON', 'Карточка']),
  weighted: z.boolean(),
  sku: z.number().int().positive().optional(),
});
export type Reference = z.infer<typeof reference>;

export function parseAuchan(value: unknown, sku: number, ingredient: string, observed: string): Reference {
  const product = z
    .object({
      productId: z.literal(sku),
      name: z.string(),
      code: z.string(),
      active: z.literal(true),
      package_display: z.string().nullable().optional(),
      price: z.object({ currency: z.literal('RUB'), value: z.number().positive(), per: z.enum(['weight_kg', 'item']) }),
      stock: z.object({ storeId: z.literal(18), not_available: z.literal(false), qty: z.number().positive() }),
    })
    .parse(value);
  const weighted = product.price.per === 'weight_kg';
  const pack = product.package_display?.trim() || product.name;
  const match = pack.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(кг|г|л|мл|шт)\.?$/i);
  if (!weighted && !match) throw Error('Неизвестная фасовка');
  const suffix = weighted ? 'кг' : match![2].toLowerCase();
  const size = weighted ? 1000 : Number(match![1].replace(',', '.')) * (['кг', 'л'].includes(suffix) ? 1000 : 1);
  const label = product.name.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(кг|г|л|мл|шт)\.?$/i);
  if (!weighted && label) {
    const u = label[2].toLowerCase();
    const scale = (unit: string) => (['кг', 'л'].includes(unit) ? 1000 : 1);
    const dimension = (unit: string) => (['г', 'кг'].includes(unit) ? 'G' : ['л', 'мл'].includes(unit) ? 'ML' : 'PCS');
    if (Number(label[1].replace(',', '.')) * scale(u) !== size || dimension(u) !== dimension(suffix))
      throw Error('Разный вес в названии и фасовке');
  }
  return reference.parse({
    chain: 'Ашан',
    source: 'JSON',
    ingredient,
    title: product.name,
    priceRub: product.price.value,
    size,
    unit: suffix === 'шт' ? 'PCS' : ['л', 'мл'].includes(suffix) ? 'ML' : 'G',
    sku,
    weighted,
    observed,
    url: 'https://www.auchan.ru/product/' + product.code + '/',
  });
}

// No confirmed Izhevsk location: keep these out of the Product table and basket rankings.
export async function readReferences() {
  const files = await Promise.all(
    ['auchan', 'x5'].map(async (name) =>
      z.array(reference).parse(JSON.parse(await readFile('prisma/prices/' + name + '.json', 'utf8'))),
    ),
  );
  return files.flat().map((r) => ({
    ...r,
    localAvailability: null,
    pricePerUnit: Math.round((r.priceRub * (r.unit === 'PCS' ? 1 : 1000) * 100) / r.size) / 100,
  }));
}

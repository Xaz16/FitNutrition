import { z } from 'zod';
import { readFile } from 'node:fs/promises';

const reference = z.object({
  chain: z.enum(['Пятёрочка', 'Перекрёсток']),
  ingredient: z.string().min(1),
  title: z.string().min(1),
  size: z.number().positive(),
  unit: z.enum(['G', 'ML', 'PCS']),
  priceRub: z.number().positive().max(999999),
  url: z.url().refine((s) => /^https:\/\/(5ka\.ru|www\.perekrestok\.ru)\/product\/[a-zA-Z0-9_-]+\/?$/.test(s)),
  observed: z.iso.date(),
  source: z.enum(['JSON', 'Карточка']),
  weighted: z.boolean(),
  sku: z.number().int().positive().optional(),
});
export type Reference = z.infer<typeof reference>;

export async function readReferences() {
  const rows = z.array(reference).parse(JSON.parse(await readFile('prisma/prices/x5.json', 'utf8')));
  return rows.map((r) => ({
    ...r,
    localAvailability: null,
    pricePerUnit: Math.round((r.priceRub * (r.unit === 'PCS' ? 1 : 1000) * 100) / r.size) / 100,
  }));
}

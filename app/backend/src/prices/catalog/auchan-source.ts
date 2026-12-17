import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import {
  SourceBlockedError,
  type CatalogOutlet,
  type CatalogProduct,
  type CatalogSource,
  type ProductDetails,
} from './catalog-source.js';

export const AUCHAN_IZHEVSK = { merchantId: 57, city: 'Ижевск' };
const API = 'https://www.auchan.ru/v1/';
const PER_PAGE = 100;
const MAX_PAGES = 30;

export const AUCHAN_CATEGORIES = [
  'yayco',
  'moloko-slivki-molochnye-kokteyli-i-sguschennoe-moloko',
  'tvorog-tvorozhnye-massy',
  'maslo-slivochnoe-margarin-mayonez',
  'kislomolochnye-produkty-kefir-smetana',
  'yogurty-i-tvorozhennye-deserty',
  'ptica',
  'myaso_2',
  'farsh',
  'rybnaya_gastronomiya',
  'moreprodukty',
  'ovoschi',
  'zelen-salaty-griby',
  'frukty-yagody',
  'orehi_suhofrukty_semechki_8',
  'krupy_1',
  'bobovye',
  'makaronnye_izdeliya',
  'konservirovannye_produkty',
  'rastitelnoe-maslo-uksus',
  'sol-specii-i-pripravy',
  'sahar_i_saharozameniteli',
  'muka-smesi-ingredienty-dlya-vypechki',
  'suhie-zavtraki-kashi-myusli',
  'hlebnye_izdeliya_1',
  'hleb-1',
  'zamorozhennye-ovoschi-i-smesi',
  'zamorozhennye-ryba-i-moreprodukty',
  'tverdye_i_polutverdye',
  'polutverdye',
  'rassolnye',
  'myagkie_i_tvorozhnye',
  'rastitelnye_tofu',
  'med_1',
  'desertnye_pasty',
] as const;

const money = z.object({ value: z.number().positive(), currency: z.literal('RUB') });
const productSchema = z.object({
  productId: z.number().int().positive(),
  code: z.string().regex(/^[\w-]+$/),
  title: z.string().trim().min(1),
  active: z.literal(true),
  categoryCodes: z.array(z.object({ name: z.string(), code: z.string() })).min(1),
  price: money.extend({ per: z.enum(['item', 'weight_kg', 'weight_100g']) }),
  oldPrice: money.nullish(),
  discount: z.object({ date_end: z.iso.date().nullish() }).nullish(),
  stock: z.object({ qty: z.number().positive(), not_available: z.literal(false) }),
  basketStep: z.number().positive(),
  brand: z.object({ name: z.string() }).nullish(),
  rating: z.number().min(0).max(5).nullish(),
  package_display: z.string().nullish(),
  catalogImageUrl: z.url({ protocol: /^https$/ }).nullish(),
});
const pageSchema = z.object({ items: z.array(z.unknown()), activeRange: z.number().int().nonnegative() });
const shopsSchema = z.object({
  shops: z.array(z.object({ merchant_id: z.number(), address_string: z.string(), is_visible: z.boolean().nullish() })),
});
const detailSchema = z.object({
  productId: z.number(),
  stock: z.object({ storeId: z.number() }),
  characteristics: z.array(z.object({ title: z.string(), value: z.union([z.string(), z.number()]).nullish() })).nullish(),
});

const kopecks = (value: number) => Math.round(value * 100) / 100;

export function parseAuchanProduct(raw: unknown): CatalogProduct | null {
  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  const weighted = p.price.per !== 'item';
  const unitsPerStep = p.price.per === 'weight_100g' ? p.basketStep * 10 : weighted ? p.basketStep : 1;
  return {
    externalId: String(p.productId),
    title: p.title.replace(/\s+/g, ' '),
    brand: p.brand?.name ?? null,
    category: p.categoryCodes.at(-1)!.name,
    categoryCodes: p.categoryCodes.map((c) => c.code),
    url: `https://www.auchan.ru/product/${p.code}/`,
    imageUrl: p.catalogImageUrl ?? null,
    packLabel: p.package_display?.trim() || null,
    weightedPack: weighted ? { size: Math.round(p.basketStep * 10000) / 10, unit: 'G' } : null,
    priceRub: kopecks(p.price.value * unitsPerStep),
    oldPriceRub: p.oldPrice && p.oldPrice.value > p.price.value ? kopecks(p.oldPrice.value * unitsPerStep) : null,
    discountUntil: p.discount?.date_end ?? null,
    stockQty: p.stock.qty,
    rating: p.rating || null,
  };
}

export function parseAuchanDetails(raw: unknown, externalId: string, merchantId: number): ProductDetails {
  const detail = detailSchema.parse(raw);
  if (String(detail.productId) !== externalId) throw new Error('Карточка относится к другому товару');
  if (detail.stock.storeId !== merchantId) throw new Error('Карточка относится к другому магазину');
  const read = (prefix: string) => {
    const value = detail.characteristics?.find((c) => c.title.startsWith(prefix))?.value;
    const number = Number(String(value ?? '').replace(',', '.'));
    return value !== null && value !== undefined && value !== '' && Number.isFinite(number) ? number : null;
  };
  const netKg = read('Масса нетто, кг');
  return {
    netGrams: netKg ? Math.round(netKg * 10000) / 10 : null,
    nutrition: {
      kcal: read('Калорийность'),
      protein: read('Белки на 100 г'),
      fat: read('Жиры на 100 г'),
      carbs: read('Углеводы на 100 г'),
    },
  };
}

export class AuchanSource implements CatalogSource {
  readonly categories = AUCHAN_CATEGORIES;

  constructor(
    private readonly shop = AUCHAN_IZHEVSK,
    private readonly api = API,
    private readonly pauseMs = 1000,
  ) {}

  async outlet(): Promise<CatalogOutlet> {
    const { shops } = shopsSchema.parse(await this.request('shops/', {}));
    const shop = shops.find((s) => s.merchant_id === this.shop.merchantId);
    if (!shop?.address_string.includes(`г ${this.shop.city}`)) throw new Error('Магазин в нужном городе не подтверждён');
    return { chainCode: 'auchan', city: this.shop.city, store: `Ашан, ${shop.address_string}` };
  }

  async category(code: string): Promise<CatalogProduct[]> {
    const products = new Map<string, CatalogProduct>();
    let received = 0;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { items, activeRange } = pageSchema.parse(
        await this.request('catalog/products', { 'filter[category]': code, page: String(page), perPage: String(PER_PAGE) }),
      );
      received += items.length;
      for (const item of items) {
        const product = parseAuchanProduct(item);
        if (product) products.set(product.externalId, product);
      }
      if (received >= activeRange) return [...products.values()];
      if (!items.length) break;
    }
    throw new Error(`Категория ${code} получена не полностью`);
  }

  async details({ externalId, url }: Pick<CatalogProduct, 'externalId' | 'url'>): Promise<ProductDetails> {
    const code = new URL(url).pathname.split('/').filter(Boolean).at(-1)!;
    return parseAuchanDetails(await this.request('catalog/product-detail', { code }), externalId, this.shop.merchantId);
  }

  private async request(path: string, query: Record<string, string>): Promise<unknown> {
    const url = new URL(path, this.api);
    url.search = new URLSearchParams({ merchantId: String(this.shop.merchantId), ...query }).toString();
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
    });
    await delay(this.pauseMs);
    if ([401, 403, 429].includes(response.status)) throw new SourceBlockedError(`HTTP ${response.status}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
}

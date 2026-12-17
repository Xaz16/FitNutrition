import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import {
  SourceBlockedError,
  type CatalogOutlet,
  type CatalogProduct,
  type CatalogSource,
  type ProductDetails,
} from './catalog-source.js';
import { readNuxtData } from './nuxt-payload.js';

export const MAGNIT_IZHEVSK = { storeCode: '180042', storeType: 'MM', city: 'Ижевск' };
const SITE = 'https://magnit.ru/';

export const MAGNIT_CATEGORIES: Record<string, string> = {
  '64047': 'Яйца',
  '64039': 'Молоко и сливки',
  '64041': 'Масло и маргарин',
  '64043': 'Растительное и безлактозное молоко',
  '64065': 'Сметана',
  '64067': 'Творог и творожная масса',
  '64063': 'Кефир и кисломолочные напитки',
  '64053': 'Густые йогурты',
  '64055': 'Питьевые йогурты',
  '64069': 'Твердые сыры',
  '64071': 'Мягкие и творожные сыры',
  '64075': 'Рассольные сыры',
  '64291': 'Курица',
  '64289': 'Полуфабрикаты из птицы',
  '64295': 'Индейка',
  '64299': 'Фарш из птицы',
  '107292': 'Птица замороженная',
  '64321': 'Фарш мясной',
  '64315': 'Говядина',
  '64317': 'Свинина',
  '64313': 'Полуфабрикаты из мяса',
  '26741': 'Мороженая рыба',
  '5010': 'Солёная рыба',
  '38559': 'Дары моря',
  '64505': 'Рыба замороженная',
  '64507': 'Креветки',
  '64511': 'Морепродукты',
  '63989': 'Помидоры и огурцы',
  '63993': 'Картофель, свекла, морковь',
  '63999': 'Лук и чеснок',
  '64001': 'Зелень и салаты',
  '64005': 'Баклажаны, кабачки, тыква',
  '64009': 'Перцы',
  '64011': 'Капуста, сельдерей, спаржа',
  '63953': 'Яблоки и груши',
  '63965': 'Цитрусы',
  '63979': 'Тропические и экзотичные фрукты',
  '64773': 'Орехи',
  '64771': 'Сухофрукты',
  '64775': 'Миксы орехов и сухофруктов',
  '64139': 'Гречка',
  '64143': 'Рис',
  '64195': 'Другие крупы',
  '64137': 'Сухие завтраки',
  '64181': 'Каши',
  '114086': 'Булгур, киноа, кускус',
  '64145': 'Бобовые',
  '114261': 'Спагетти, лапша, паста',
  '114262': 'Фигурные макароны',
  '114263': 'Рожки, ракушки, спиральки',
  '64227': 'Фасоль',
  '64231': 'Томаты и томатная паста',
  '64225': 'Горошек и кукуруза',
  '107240': 'Подсолнечное масло',
  '107239': 'Оливковое масло',
  '107241': 'Другие масла',
  '64165': 'Горчица, аджика, острые',
  '114087': 'Азиатские соусы',
  '64593': 'Азиатская кухня',
  '64155': 'Соль и перец',
  '64157': 'Приправы и специи',
  '64153': 'Сахар',
  '64169': 'Мука',
  '65023': 'Просто хлеб',
  '65025': 'Батоны и багеты',
  '65029': 'Лаваши и лепешки',
  '65007': 'Хлебцы',
  '64495': 'Овощи замороженные',
  '64497': 'Смеси овощные',
  '64765': 'Мёд',
  '64769': 'Пасты',
};

const price = z
  .string()
  .regex(/^\d[\d\s]*(\.\d{1,2})?$/)
  .transform((value) => Number(value.replace(/\s/g, '')))
  .pipe(z.number().positive());
const productSchema = z.object({
  id: z.string().regex(/^\d+$/),
  title: z.string().trim().min(1),
  link: z.string().regex(/^\/product\/[\w-]+$/),
  image: z.url({ protocol: /^https$/ }).nullish(),
  price,
  oldPrice: z.union([z.literal(''), price]).nullish(),
  quantity: z.number().positive(),
  ratings: z.object({ rating: z.number().min(0).max(5).nullish() }).nullish(),
  weighted: z.object({ isWeighted: z.boolean(), step: z.number().positive().nullish() }),
});
const listingSchema = z.object({ goods: z.array(z.unknown()), pagination: z.object({ total: z.number() }) });
const storeSchema = z.object({ address: z.string(), externalId: z.object({ storeCode: z.string() }) });
const cardSchema = z.object({
  id: z.string(),
  storeCode: z.string(),
  details: z.array(
    z.object({
      name: z.string(),
      parameters: z.array(z.object({ name: z.string(), value: z.string().nullish() })).nullish(),
    }),
  ),
});

const entry = (data: Record<string, unknown>, part: string) =>
  Object.entries(data).find(([key, value]) => key.includes(part) && value !== null)?.[1];

export function parseMagnitProduct(raw: unknown, code: string): CatalogProduct | null {
  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  if (p.weighted.isWeighted && !p.weighted.step) return null;
  return {
    externalId: p.id,
    title: p.title.replace(/\s+/g, ' '),
    brand: null,
    category: MAGNIT_CATEGORIES[code] ?? code,
    categoryCodes: [code],
    url: new URL(p.link, SITE).href,
    imageUrl: p.image ?? null,
    packLabel: null,
    weightedPack: p.weighted.isWeighted && p.weighted.step ? { size: p.weighted.step, unit: 'G' } : null,
    priceRub: p.price,
    oldPriceRub: p.oldPrice && p.oldPrice > p.price ? p.oldPrice : null,
    discountUntil: null,
    stockQty: p.quantity,
    rating: p.ratings?.rating || null,
  };
}

export function parseMagnitListing(html: string, code: string, storeCode: string): CatalogProduct[] {
  const data = readNuxtData(html);
  if (!Object.keys(data).some((key) => key.startsWith(`category-trees:${storeCode}:`))) {
    throw new Error('Раздел относится к другому магазину');
  }
  const { goods, pagination } = listingSchema.parse(entry(data, 'goods-search:'));
  if (!goods.length && pagination.total > 0) throw new Error(`Раздел ${code} получен пустым`);
  return goods.map((item) => parseMagnitProduct(item, code)).filter((p) => p !== null);
}

export function parseMagnitDetails(html: string, externalId: string, storeCode: string): ProductDetails {
  const card = cardSchema.parse(entry(readNuxtData(html), 'goods-detail:'));
  if (card.id !== externalId) throw new Error('Карточка относится к другому товару');
  if (card.storeCode !== storeCode) throw new Error('Карточка относится к другому магазину');
  const read = (section: string, name: string) => {
    const value = card.details.find((d) => d.name === section)?.parameters?.find((p) => p.name === name)?.value;
    const number = Number(value?.replace(',', '.'));
    return value && Number.isFinite(number) ? number : null;
  };
  const netKg = read('Характеристики', 'Вес, кг');
  return {
    netGrams: netKg ? Math.round(netKg * 10000) / 10 : null,
    nutrition: {
      kcal: read('На 100 г', 'Ккал'),
      protein: read('На 100 г', 'Белки'),
      fat: read('На 100 г', 'Жиры'),
      carbs: read('На 100 г', 'Углеводы'),
    },
  };
}

export class MagnitSource implements CatalogSource {
  readonly categories = Object.keys(MAGNIT_CATEGORIES);

  constructor(
    private readonly shop = MAGNIT_IZHEVSK,
    private readonly site = SITE,
    private readonly pauseMs = 1000,
  ) {}

  async outlet(): Promise<CatalogOutlet> {
    const response = await this.request('webgate/v1/stores-facade/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ externalId: { owner: 'OWNER_MAGNIT', storeCode: this.shop.storeCode } }),
    });
    const store = storeSchema.parse(await response.json());
    if (store.externalId.storeCode !== this.shop.storeCode || !store.address.includes(`г ${this.shop.city}`)) {
      throw new Error('Магазин в нужном городе не подтверждён');
    }
    return { chainCode: 'magnit', city: this.shop.city, store: `Магнит, ${store.address}` };
  }

  async category(code: string): Promise<CatalogProduct[]> {
    const response = await this.request(`catalog/${code}`);
    return parseMagnitListing(await response.text(), code, this.shop.storeCode);
  }

  async details({ externalId, url }: Pick<CatalogProduct, 'externalId' | 'url'>): Promise<ProductDetails> {
    const response = await this.request(new URL(url).pathname.slice(1));
    return parseMagnitDetails(await response.text(), externalId, this.shop.storeCode);
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const cookie = {
      shopCode: this.shop.storeCode,
      x_shop_type: this.shop.storeType,
      nmg_dt: 'DELIVERY_TYPE_PICKUP',
      nmg_sp: 'Y',
    };
    const response = await fetch(new URL(path, this.site), {
      ...init,
      headers: {
        ...init.headers,
        Cookie: Object.entries(cookie)
          .map(([name, value]) => `${name}=${value}`)
          .join('; '),
      },
      signal: AbortSignal.timeout(25000),
    });
    await delay(this.pauseMs);
    if ([401, 403, 429].includes(response.status)) throw new SourceBlockedError(`HTTP ${response.status}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response;
  }
}

import { PriceProvider } from './price-provider.js';

export const store = 'Ижевск, ш Воткинское, д 104';
export const catalog = {
  Гречка: '3152910002-krupa_grechnevaya_1_sort_fasovannaya_800g',
  Рис: '3152910003-ris-kruglyy-fasovannyy-800g',
  'Овсяные хлопья': '1000146531-tsar_khlopya_ovsyanye_gerkules_400g_briket_soyuzpishcheprom_20',
  'Куриное филе': '1000233462-file_tsb_okhl_lotok_1_kg_v_lotok_ooo_soyuzptitseprom_5',
  Картофель: '9072651210-kartofel_1kg',
  Банан: '9072651501-banany',
  Морковь: '9072651201-morkov',
  'Лук репчатый': '9072651204-luk_repchatyy',
  Огурцы: '3412110001-ogurtsy_gladkie',
  Помидоры: '3412070012-tomaty',
  Яблоко: '9039215501-yabloki_novyy_urozhay',
  Свёкла: '3412070011-svekla',
  'Капуста белокочанная': '9072651205-kapusta_belokochannaya_1kg',
  Кабачок: '3412080003-kabachki',
  Чеснок: '3412060011-chesnok',
} as const;
export type Item = keyof typeof catalog;
export const productUrl = (item: Item) => 'https://magnit.ru/product/' + catalog[item];

export function parseProduct(html: string, item: Item, ingredientId: number) {
  const title = html.match(/<title>(.*?)<\/title>/i)?.[1];
  if (!title?.endsWith('г ' + store)) throw new Error('Адрес магазина не подтверждён');
  const json = html.match(/<script[^>]+id="product-scheme"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) throw new Error('Нет описания товара');
  const p = JSON.parse(json);
  if (p['@type'] !== 'Product' || p.url?.split('?')[0] !== productUrl(item) || p.offers?.priceCurrency !== 'RUB')
    throw new Error('Неверный товар или валюта');
  const status = p.offers.availability;
  if (!['https://schema.org/InStock', 'https://schema.org/OutOfStock'].includes(status)) throw new Error('Наличие неизвестно');
  // The actual package can differ from the URL slug and the per-kilogram price.
  const heading = html
    .match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]
    ?.replace(/<[^>]+>/g, '')
    .trim();
  const weight = heading?.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(кг|г)$/i);
  if (!weight) throw new Error('Не указан вес');
  const packSize = Math.round(Number(weight[1].replace(',', '.')) * (weight[2].toLowerCase() === 'кг' ? 1000 : 1) * 10) / 10;
  return {
    ingredientId,
    externalId: catalog[item],
    title: p.name,
    packSize,
    packUnit: 'G',
    priceRub: Number(p.offers.price),
    inStock: status.endsWith('/InStock'),
  };
}

export class MagnitProvider extends PriceProvider {
  constructor(
    private item: Item,
    private id: number,
  ) {
    super();
  }
  protected async read() {
    const sourceUrl = productUrl(this.item) + '?shopCode=180042&shopType=1';
    const response = await fetch(sourceUrl, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const parts: Uint8Array[] = [];
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Пустой ответ');
    let bytes = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 4_000_000) throw new Error('Слишком большая карточка');
        parts.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const offer = parseProduct(Buffer.concat(parts).toString('utf8'), this.item, this.id);
    return { city: 'Ижевск', store, sourceUrl, chainCode: 'magnit', observedAt: new Date().toISOString(), offers: [offer] };
  }
}

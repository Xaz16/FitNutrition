import { PriceProvider, type PriceSnapshot } from './price-provider.js';
import { storePage } from './store-page.js';

export const site = 'https://taumart.ru/catalog/';
export const outlet = 'Тау-Март, доставка по Ижевску';
// Verified product IDs only. Never infer an ingredient from an advertisement on the same page.
export const pages: Record<string, Record<string, [string, string]>> = {
  'ovoschi-i-frukty': {
    3769: ['Картофель', 'Картофель'],
    3766: ['Лук репчатый', 'Лук репчатый'],
    3758: ['Морковь', 'Морковь свежая'],
    3776: ['Капуста белокочанная', 'Капуста белокачанная'],
    4329: ['Яблоко', 'Яблоки'],
    3786: ['Апельсин', 'Апельсины'],
    6571: ['Помидоры', 'Помидоры свежие'],
    3763: ['Свёкла', 'Свекла свежая'],
    3760: ['Перец болгарский', 'Перец болгарский'],
    4267: ['Грецкие орехи', 'Грецкий орех'],
    4269: ['Изюм', 'Изюм'],
    11139: ['Банан', 'Бананы'],
  },
  'bakaleya/krupy': { 4877: ['Гречка', 'Крупа гречневая'], 4881: ['Рис', 'Рис длиннозерный'] },
  'ptica-i-polufabrikaty-iz-pticy/kurinoe-file': { 2235: ['Куриное филе', 'Филе цыпленка-бройлера'] },
  'yayco-fasovannoe/kurinoe': { 5180: ['Яйцо куриное', 'Яйцо'] },
  'molochnaya-produkciya/tvorog-tvorozhnaya-massa': { 3695: ['Творог 5%', 'Творог 5%'] },
  'molochnaya-produkciya/smetana': { 3380: ['Сметана 15%', 'Сметана 15%'] },
  'bakaleya/muka': { 2366: ['Мука пшеничная', 'Мука пшеничная'] },
  'bakaleya/sol-i-sahar': { 5395: ['Сахар', 'Сахарный песок'] },
  'bakaleya/maslo-rastitelnoe': { 10712: ['Масло подсолнечное', 'Масло подсолнечное'] },
};
export function parseTau(html: string, page: string, ids: Map<string, number>) {
  if (!pages[page] || !/<title>[^<]*в Ижевске[^<]*(?:Тау-Март|Taumart)[^<]*<\/title>/i.test(html))
    throw new Error('Город не подтверждён');
  const offers: PriceSnapshot['offers'] = [];
  for (const card of html.split('data-entity="item"').slice(1)) {
    const button = card.match(/<button\b[^>]*data-entity="add-to-cart-btn--list"[^>]*>/)?.[0];
    if (!button || /\sdisabled\b|aria-disabled="true"/.test(button)) continue;
    const externalId = button.match(/data-product-id="(\d+)"/)?.[1];
    if (!externalId || !pages[page][externalId]) continue;
    const [name, prefix] = pages[page][externalId];
    const ingredientId = ids.get(name);
    const title = card
      .match(/card__title-text">([^<]+)</)?.[1]
      ?.replace(/\s+/g, ' ')
      .trim();
    if (!ingredientId || !title?.startsWith(prefix)) continue;
    const qty = title.match(/(?:^|\s)~?(\d+(?:[.,]\d+)?)\s*(кг|г|мл|л|шт)(?:\.|\s|$)/);
    if (!qty) continue;
    const packSize = Math.round(Number(qty[1].replace(',', '.')) * (['кг', 'л'].includes(qty[2]) ? 1000 : 1) * 10) / 10;
    const ratio = Number(button.match(/data-measure-ratio="([\d.]+)"/)?.[1]);
    const measure = card.match(/data-measure-title="([^"]+)"/)?.[1];
    if (measure === 'кг' ? ratio * 1000 !== packSize : !['уп', 'шт'].includes(measure ?? '') || ratio !== 1) continue;
    // The cart attribute is the ordinary price for a single order increment, including weighed produce.
    const priceRub = Number(button.match(/data-product-price="([\d.]+)"/)?.[1]);
    if (!(priceRub > 0)) continue;
    offers.push({
      ingredientId,
      externalId,
      title,
      priceRub,
      packSize,
      packUnit: qty[2] === 'шт' ? 'PCS' : ['л', 'мл'].includes(qty[2]) ? 'ML' : 'G',
      inStock: true,
    });
  }
  return offers;
}
export class TauProvider extends PriceProvider {
  constructor(
    private page: string,
    private ids: Map<string, number>,
  ) {
    super();
  }
  protected async read() {
    if (!Object.hasOwn(pages, this.page)) throw new Error('Неизвестный раздел');
    const sourceUrl = site + this.page + '/';
    const offers = parseTau(await storePage(sourceUrl), this.page, this.ids);
    return { chainCode: 'taumart', store: outlet, city: 'Ижевск', sourceUrl, offers, observedAt: new Date().toISOString() };
  }
}

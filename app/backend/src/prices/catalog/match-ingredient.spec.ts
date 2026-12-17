import { ingredients as seed } from '../../../prisma/seed-data.js';
import type { CatalogProduct } from './catalog-source.js';
import { rulesFor } from './ingredient-rules.js';
import { matchIngredient } from './match-ingredient.js';

const ingredients = seed.map((i, index) => ({ id: index + 1, name: i.name, baseUnit: i.unit }));
const product = (title: string, category: string, extra: Partial<CatalogProduct> = {}): CatalogProduct => ({
  externalId: '1',
  title,
  brand: null,
  category,
  categoryCodes: [category],
  url: 'https://www.auchan.ru/product/item/',
  imageUrl: null,
  packLabel: null,
  weightedPack: null,
  priceRub: 100,
  oldPriceRub: null,
  discountUntil: null,
  stockQty: 10,
  rating: null,
  ...extra,
});
const matched = (title: string, category: string, chain = 'auchan') =>
  matchIngredient(product(title, category), ingredients, rulesFor(chain))?.ingredient.name ?? null;

it.each(['auchan', 'magnit'])('has a rule for every ingredient of the dish catalog in %s', (chain) =>
  expect(ingredients.filter((i) => !rulesFor(chain)[i.name]).map((i) => i.name)).toEqual([]),
);

it.each([
  ['Крупа гречневая «Каждый день», 1 кг', 'grechka', 'Гречка'],
  ['Мед «Каждый день» натуральный цветочный, 1 кг', 'med_1', 'Мёд'],
  ['Мякоть говядины «Родные места», 700 г', 'govyadina_telyatina_1', 'Говядина'],
  ['Хлеб «Челны-Хлеб» Цельнозерновой нарезка, 300 г', 'hlebnye_izdeliya_1', 'Хлеб цельнозерновой'],
])('matches %s', (title, category, name) => expect(matched(title, category)).toBe(name));

it.each([
  ['Крупа гречневая «Увелка» с грибами по-старорусски, 150 г', 'grechka'],
  ['Медовый продукт «Каждый день» цветочный, 1 кг', 'med_1'],
  ['Суповой набор «Каждый день» говяжий, ~ 0,7 кг', 'govyadina_telyatina_1'],
  ['Хлебцы цельнозерновые АШАН, 90 г', 'hlebnye_izdeliya_1'],
  ['Лосось вяленый «Авача» соломка, 80 г', 'rybnaya_gastronomiya'],
  ['Сахар «Каждый День», 4 г', 'sahar_i_saharozameniteli'],
  ['Гречка «Мистраль», 900 г', 'kashi'],
])('does not match %s', (title, category) => expect(matched(title, category)).toBeNull());

it('uses the order step as the pack of a weighted product', () => {
  const match = matchIngredient(
    product('Бананы, вес', 'frukty-yagody', { weightedPack: { size: 400, unit: 'G' } }),
    ingredients,
    rulesFor('auchan'),
  );
  expect(match?.pack).toEqual({ kind: 'known', pack: { size: 400, unit: 'G' } });
});

it.each([
  ['Крупа Гречневая первый сорт фасованная 800г', '64139', 'Гречка'],
  ['Длиннозерный рис пропаренный Семейные секреты/Магнит 800г', '64143', 'Рис'],
  ['Куриное яйцо C1 10шт в ассортименте', '64047', 'Яйцо куриное'],
  ['Орехи грецкие очищенные', '64773', 'Грецкие орехи'],
  ['Минтай Магнит/Северная гавань филе 600г', '64505', 'Минтай'],
])('matches %s from Magnit', (title, category, name) => expect(matched(title, category, 'magnit')).toBe(name));

it.each([
  ['Яйца перепелиные 20шт', '64047'],
  ['Филе Минтая Скорожарка порционный в панировке 250г', '26741'],
  ['Масло подсолнечное Mr. Ricco с маслом Авокадо 1л', '107240'],
  ['Фасоль Магнит Красная в томатном соусе 400г', '64227'],
  ['Свекла вареная 500г', '63993'],
  ['Лавашики пшеничные Ухуд 360г', '65029'],
])('does not match %s from Magnit', (title, category) => expect(matched(title, category, 'magnit')).toBeNull());

it('rejects a chain without matching rules', () => expect(() => rulesFor('lenta')).toThrow('Нет правил'));

import { ingredients as seed } from '../../../prisma/seed-data.js';
import type { CatalogProduct } from './catalog-source.js';
import { INGREDIENT_RULES } from './ingredient-rules.js';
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
const matched = (title: string, category: string) =>
  matchIngredient(product(title, category), ingredients)?.ingredient.name ?? null;

it('has a rule for every ingredient of the dish catalog', () =>
  expect(ingredients.filter((i) => !INGREDIENT_RULES[i.name]).map((i) => i.name)).toEqual([]));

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
  const match = matchIngredient(product('Бананы, вес', 'frukty-yagody', { weightedPack: { size: 400, unit: 'G' } }), ingredients);
  expect(match?.pack).toEqual({ kind: 'known', pack: { size: 400, unit: 'G' } });
});

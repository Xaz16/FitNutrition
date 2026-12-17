import { parseMagnitDetails, parseMagnitListing, parseMagnitProduct } from './magnit-source.js';
import { magnitPage } from '../../../test/magnit-page.js';

const raw = {
  id: '1000294750',
  title: 'Сельдь  филе-кусочки 400г',
  link: '/product/1000294750-seld',
  image: 'https://images-foodtech.magnit.ru/a.jpeg@webp',
  price: '1 239.99',
  oldPrice: '1 349.99',
  quantity: 14,
  ratings: { rating: 4.8 },
  weighted: { isWeighted: false, step: null },
};

it('keeps price, discount, stock and rating', () =>
  expect(parseMagnitProduct(raw, '5009')).toMatchObject({
    externalId: '1000294750',
    title: 'Сельдь филе-кусочки 400г',
    url: 'https://magnit.ru/product/1000294750-seld',
    categoryCodes: ['5009'],
    priceRub: 1239.99,
    oldPriceRub: 1349.99,
    stockQty: 14,
    rating: 4.8,
    weightedPack: null,
  }));

it('treats the price of a weighted product as the price of one order step', () =>
  expect(
    parseMagnitProduct({ ...raw, price: '41.99', oldPrice: '', weighted: { isWeighted: true, step: 700 } }, '63993'),
  ).toMatchObject({ priceRub: 41.99, oldPriceRub: null, weightedPack: { size: 700, unit: 'G' } }));

it.each([
  { price: '' },
  { price: '0' },
  { quantity: 0 },
  { link: 'https://example.org/product/1' },
  { weighted: { isWeighted: true, step: null } },
])('skips an unusable product %o', (change) => expect(parseMagnitProduct({ ...raw, ...change }, '5009')).toBeNull());

const listing = { 'magnit:goods-search:1': { goods: [raw], pagination: { total: 1 } } };

it('reads a listing only for the requested store', () => {
  const page = magnitPage({ 'category-trees:180042:express:3': true, ...listing });
  expect(parseMagnitListing(page, '5009', '180042')).toHaveLength(1);
  const otherStore = magnitPage({ 'category-trees:992301:dostavka:3': true, ...listing });
  expect(() => parseMagnitListing(otherStore, '5009', '180042')).toThrow('другому магазину');
});

const card = {
  id: '1000294750',
  storeCode: '180042',
  details: [
    {
      name: 'На 100 г',
      parameters: [
        { name: 'Ккал', value: '80' },
        { name: 'Жиры', value: '0,4' },
      ],
    },
    { name: 'Характеристики', parameters: [{ name: 'Вес, кг', value: '2' }] },
  ],
};
const cardPage = (change = {}) => magnitPage({ 'magnit:goods-detail:0': { ...card, ...change } });

it('reads nutrition per 100 g and leaves unknown values empty', () =>
  expect(parseMagnitDetails(cardPage(), '1000294750', '180042')).toEqual({
    netGrams: 2000,
    nutrition: { kcal: 80, protein: null, fat: 0.4, carbs: null },
  }));

it('rejects a card of the default store or another product', () => {
  expect(() => parseMagnitDetails(cardPage({ storeCode: '992301' }), '1000294750', '180042')).toThrow('другому магазину');
  expect(() => parseMagnitDetails(cardPage(), '1', '180042')).toThrow('другому товару');
});

it('reports a page without product data', () =>
  expect(() => parseMagnitListing('<html></html>', '5009', '180042')).toThrow('нет данных'));

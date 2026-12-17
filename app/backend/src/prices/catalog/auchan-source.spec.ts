import { parseAuchanDetails, parseAuchanProduct } from './auchan-source.js';

const raw = {
  productId: 47295,
  code: 'krupa-grechnevaya-900-g',
  title: 'Крупа  гречневая, 900 г',
  active: true,
  categoryCodes: [
    { name: 'Бакалея', code: 'bakaleya' },
    { name: 'Гречка', code: 'grechka' },
  ],
  price: { value: 89.99, currency: 'RUB', per: 'item' },
  oldPrice: { value: 149.99, currency: 'RUB' },
  discount: { date_end: '2027-01-20' },
  stock: { qty: 30, storeId: 97, not_available: false },
  basketStep: 1,
  brand: { name: 'Степь' },
  rating: 4.2,
  package_display: '900 г',
  catalogImageUrl: 'https://www.auchan.ru/files/original/6013160',
};
const price = (value: number, per: string) => ({ value, currency: 'RUB', per });

it('keeps price, discount, stock, brand and rating', () =>
  expect(parseAuchanProduct(raw)).toMatchObject({
    externalId: '47295',
    title: 'Крупа гречневая, 900 г',
    category: 'Гречка',
    priceRub: 89.99,
    oldPriceRub: 149.99,
    discountUntil: '2027-01-20',
    stockQty: 30,
    brand: 'Степь',
    rating: 4.2,
    weightedPack: null,
  }));

it('converts prices per kilogram and per 100 g to the order step', () => {
  expect(parseAuchanProduct({ ...raw, oldPrice: null, basketStep: 0.5, price: price(39.99, 'weight_kg') })).toMatchObject({
    priceRub: 20,
    weightedPack: { size: 500, unit: 'G' },
  });
  expect(parseAuchanProduct({ ...raw, oldPrice: null, basketStep: 0.2, price: price(71, 'weight_100g') })).toMatchObject({
    priceRub: 142,
    weightedPack: { size: 200, unit: 'G' },
  });
});

it.each([
  { active: false },
  { stock: { qty: 0, not_available: false } },
  { stock: { qty: 5, not_available: true } },
  { price: price(0, 'item') },
  { price: price(10, 'pallet') },
  { code: '../admin' },
])('skips an unusable product %o', (change) => expect(parseAuchanProduct({ ...raw, ...change })).toBeNull());

const detail = {
  productId: 47295,
  stock: { storeId: 57 },
  characteristics: [
    { title: 'Масса нетто, кг', value: '0.9' },
    { title: 'Калорийность', value: 330 },
    { title: 'Белки на 100 г, г', value: 12.6 },
  ],
};

it('reads nutrition and leaves unknown values empty', () =>
  expect(parseAuchanDetails(detail, '47295', 57)).toEqual({
    netGrams: 900,
    nutrition: { kcal: 330, protein: 12.6, fat: null, carbs: null },
  }));

it('rejects a card of another store or product', () => {
  expect(() => parseAuchanDetails(detail, '47295', 3)).toThrow('другому магазину');
  expect(() => parseAuchanDetails(detail, '1', 57)).toThrow('другому товару');
});

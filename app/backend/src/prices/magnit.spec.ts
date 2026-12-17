import { parseProduct, productUrl, store } from './magnit.js';
const page =
  '<title>Картофель | Респ Удмуртская, г ' +
  store +
  '</title><h1>Картофель <span>2кг</span></h1>' +
  '<script id="product-scheme">' +
  JSON.stringify({
    '@type': 'Product',
    url: productUrl('Картофель'),
    name: 'Картофель',
    offers: { price: 99.98, priceCurrency: 'RUB', availability: 'https://schema.org/InStock' },
  }) +
  '</script>';
describe('Magnit product card', () => {
  it('uses the package on the page even when slug says 1kg', () => {
    expect(parseProduct(page, 'Картофель', 7)).toMatchObject({ ingredientId: 7, priceRub: 99.98, packSize: 2000, inStock: true });
  });
  it.each([
    ['Ижевск', 'Краснодар'],
    ['104', '105'],
    ['2кг', ''],
    ['RUB', 'USD'],
    ['InStock', 'Unknown'],
    ['9072651210', '123'],
  ])('rejects invalid %s', (from, to) => {
    expect(() => parseProduct(page.replace(from, to), 'Картофель', 7)).toThrow();
  });
  it('keeps unavailable items out of stock', () =>
    expect(parseProduct(page.replace('InStock', 'OutOfStock'), 'Картофель', 7).inStock).toBe(false));
});

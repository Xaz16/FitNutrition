import { parseTau } from './taumart.js';
import { isDue } from './refresh.service.js';
const html =
  '<title>Овощи в Ижевске | Тау-Март</title><div data-entity="item"><span class="card__title-text">Морковь свежая ~500 г</span><div>По карте 29 ₽</div><button data-entity="add-to-cart-btn--list" data-product-id="3758" data-measure-ratio="0.5" data-product-price="34.5"></button><input data-measure-title="кг"></div>';
const read = (s: string) => parseTau(s, 'ovoschi-i-frukty', new Map([['Морковь', 19]]));
it('reads the regular price for 500 g, not a loyalty price', () =>
  expect(read(html)).toMatchObject([{ ingredientId: 19, packSize: 500, priceRub: 34.5 }]));
it('checks the city', () => expect(() => read(html.replace('Ижевске', 'Казани'))).toThrow());
it.each([
  ['3758', '321'],
  ['Морковь', 'Сок'],
  ['34.5', '0'],
  ['0.5', '1'],
  ['<button', '<button disabled'],
])('rejects suspicious card: %s', (a, b) => expect(read(html.replace(a, b))).toEqual([]));
it('refreshes after 24 hours', () => {
  const last = new Date(0);
  expect(isDue(new Date(86399999), last)).toBe(false);
  expect(isDue(new Date(86400000), last)).toBe(true);
  expect(isDue(last, null)).toBe(true);
});

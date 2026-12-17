import { parseAuchan, readReferences } from './reference.js';
const p = {
  productId: 23,
  code: 'rice',
  name: 'Рис',
  active: true,
  package_display: '0,9 кг',
  price: { value: 90, currency: 'RUB', per: 'item' },
  stock: { storeId: 18, not_available: false, qty: 2 },
};
const parse = (input: unknown) => parseAuchan(input, 23, 'Рис', '2026-12-17');
it('normalizes kg', () => expect(parse(p).size).toEqual(900));
it('preserves a per kg quote', () =>
  expect(parse({ ...p, price: { ...p.price, per: 'weight_kg' } })).toMatchObject({ weighted: true, size: 1000 }));
it.each([
  { productId: 24 },
  { stock: { ...p.stock, storeId: 1 } },
  { active: false },
  { stock: { ...p.stock, qty: 0 } },
  { package_display: '?' },
  { price: { ...p.price, per: 'weight_100g' } },
])('rejects invalid quote %o', (change) => expect(() => parse({ ...p, ...change })).toThrow());
it('keeps reference prices separate', async () => {
  const rows = await readReferences();
  expect(new Set(rows.map((r) => r.chain)).size).toBe(3);
  expect(rows.every((r) => r.localAvailability === null && r.pricePerUnit > 0)).toBe(true);
});

it('rejects conflicting weights in the label and package', () =>
  expect(() => parse({ ...p, name: 'Рис, 500 г' })).toThrow('Разный вес'));

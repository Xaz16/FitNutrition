import { readReferences } from './reference.js';

it('keeps reference prices separate from local ones', async () => {
  const rows = await readReferences();
  expect(new Set(rows.map((r) => r.chain))).toEqual(new Set(['Пятёрочка', 'Перекрёсток']));
  expect(rows.every((r) => r.localAvailability === null && r.pricePerUnit > 0)).toBe(true);
});

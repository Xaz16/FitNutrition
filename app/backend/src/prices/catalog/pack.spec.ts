import { packInUnit, parsePack, resolvePack } from './pack.js';

it.each([
  ['Гречка, 900 г', 900, 'G'],
  ['Рис, 0,5 кг.', 500, 'G'],
  ['Гречка в пакетиках, 5х80 г', 400, 'G'],
  ['Яйцо С1, 10 шт', 10, 'PCS'],
  ['Масло, 1.8 л', 1800, 'ML'],
  ['Гречка ядрица 5пак*80г', 400, 'G'],
  ['Куриное яйцо C1 10шт в ассортименте', 10, 'PCS'],
])('reads the pack from "%s"', (text, size, unit) => expect(parsePack(text)).toEqual({ size, unit }));

it.each([null, '', 'Бананы, вес', 'Молоко 2,5%', 'Сахар, 0 г'])('does not guess a pack from %o', (text) =>
  expect(parsePack(text)).toBeNull(),
);

it('converts grams to millilitres only when the density is known', () => {
  expect(packInUnit({ size: 1030, unit: 'G' }, 'ML', 1.03)).toEqual({ size: 1000, unit: 'ML' });
  expect(packInUnit({ size: 1030, unit: 'G' }, 'ML')).toBeNull();
  expect(packInUnit({ size: 3, unit: 'PCS' }, 'G', 1)).toBeNull();
});

it('reports a conflict when the title and the label disagree', () =>
  expect(resolvePack('Сельдерей стебли, 500 г', '1 кг', 'G')).toEqual({ kind: 'conflict' }));

it('prefers the size declared in the ingredient unit', () =>
  expect(resolvePack('Чеснок, 3 шт', '100 г', 'G')).toEqual({ kind: 'known', pack: { size: 100, unit: 'G' } }));

import { PriceProvider, HttpPriceProvider, priceSnapshotSchema } from './price-provider.js';

export const snapshot = () => ({
  city: 'Ижевск',
  chainCode: 'lenta',
  store: 'Тестовый магазин',
  sourceUrl: 'https://example.org/catalog',
  observedAt: '2026-01-01T10:00:00Z',
  offers: [
    { ingredientId: 1, externalId: 'rice-1', title: 'Рис 500 г', packSize: 500, packUnit: 'G', priceRub: 99.9, inStock: true },
  ],
});

class MemoryProvider extends PriceProvider {
  constructor(private readonly value: unknown) {
    super();
  }
  protected async read() {
    return this.value;
  }
}

describe('price snapshot validation', () => {
  it('accepts a source date, city, store and a complete offer', async () => {
    expect(await new MemoryProvider(snapshot()).load()).toEqual(snapshot());
  });
  it.each([0, -1, NaN, Infinity])('rejects invalid price %s', (priceRub) => {
    const data = snapshot();
    data.offers[0].priceRub = priceRub;
    expect(priceSnapshotSchema.safeParse(data).success).toBe(false);
  });
  it.each([0, -100])('rejects invalid package size %s', (packSize) => {
    const data = snapshot();
    data.offers[0].packSize = packSize;
    expect(priceSnapshotSchema.safeParse(data).success).toBe(false);
  });
  it('rejects duplicate ingredient mappings before saving anything', async () => {
    const data = snapshot();
    data.offers.push({ ...data.offers[0], externalId: 'other' });
    await expect(new MemoryProvider(data).load()).rejects.toThrow('повторяются');
  });
  it('rejects a future observation date', async () => {
    await expect(new MemoryProvider(snapshot()).load(new Date('2025-01-01'))).rejects.toThrow('будущем');
  });
  it('rejects empty snapshots', () => {
    expect(priceSnapshotSchema.safeParse({ ...snapshot(), offers: [] }).success).toBe(false);
  });
  it('rejects a missing city', () => {
    expect(priceSnapshotSchema.safeParse({ ...snapshot(), city: '' }).success).toBe(false);
  });
  it('requires an explicit boolean availability', () => {
    const data = snapshot();
    expect(priceSnapshotSchema.safeParse({ ...data, offers: [{ ...data.offers[0], inStock: 'false' }] }).success).toBe(false);
  });
  it('rejects an unsupported unit', () => {
    const data = snapshot();
    expect(priceSnapshotSchema.safeParse({ ...data, offers: [{ ...data.offers[0], packUnit: 'KG' }] }).success).toBe(false);
  });
  it('rejects an unencrypted remote feed', () => {
    expect(() => new HttpPriceProvider('http://example.org/feed')).toThrow('HTTPS');
  });
  it('rejects credentials embedded in a feed URL', () => {
    expect(() => new HttpPriceProvider('https://user:password@example.org/feed')).toThrow();
  });
});

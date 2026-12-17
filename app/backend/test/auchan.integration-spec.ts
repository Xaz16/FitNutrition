import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AUCHAN_IZHEVSK, AuchanSource } from '../src/prices/catalog/auchan-source.js';
import { collectCatalog } from '../src/prices/catalog/catalog-snapshot.js';
import { SourceBlockedError } from '../src/prices/catalog/catalog-source.js';

const item = (productId: number) => ({
  productId,
  code: `item-${productId}`,
  title: 'Крупа гречневая, 900 г',
  active: true,
  categoryCodes: [{ name: 'Гречка', code: 'grechka' }],
  price: { value: productId, currency: 'RUB', per: 'item' },
  stock: { qty: 3, not_available: false },
  basketStep: 1,
});
const ingredients = [{ id: 1, name: 'Гречка', baseUnit: 'G' as const }];

describe('Auchan catalog over HTTP', () => {
  let server: Server;
  let source: AuchanSource;
  let address = 'Удмуртская Респ, г Ижевск, ул Ленина, д 136';
  let status = 200;
  let brokenCategory = '';
  const requested: URL[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      const url = new URL(req.url!, 'http://localhost');
      requested.push(url);
      const page = Number(url.searchParams.get('page'));
      const body = url.pathname.endsWith('/shops/')
        ? { shops: [{ merchant_id: 57, address_string: address }] }
        : url.pathname.endsWith('/product-detail')
          ? { productId: Number(url.searchParams.get('code')!.split('-')[1]), stock: { storeId: 57 }, characteristics: [] }
          : { activeRange: 3, items: page === 1 ? [item(1), item(2)] : [item(3)] };
      const failed = brokenCategory && url.searchParams.get('filter[category]') === brokenCategory;
      res.writeHead(failed ? 500 : status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    source = new AuchanSource(AUCHAN_IZHEVSK, `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`, 0);
  });
  beforeEach(() => {
    address = 'Удмуртская Респ, г Ижевск, ул Ленина, д 136';
    status = 200;
    brokenCategory = '';
    requested.length = 0;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it('walks every page of a category for the Izhevsk store', async () => {
    expect((await source.category('grechka')).map((p) => p.externalId)).toEqual(['1', '2', '3']);
    expect(requested.map((u) => u.searchParams.get('page'))).toEqual(['1', '2']);
    expect(requested.every((u) => u.searchParams.get('merchantId') === '57')).toBe(true);
  });

  it('refuses a store located in another city', async () => {
    address = 'г Самара, тер 24 км Московского шоссе';
    await expect(source.outlet()).rejects.toThrow('не подтверждён');
  });

  it('stops at once when the site blocks requests', async () => {
    status = 403;
    await expect(source.category('grechka')).rejects.toBeInstanceOf(SourceBlockedError);
    expect(requested).toHaveLength(1);
  });

  it('keeps the remaining categories when one of them fails', async () => {
    brokenCategory = source.categories[0];
    const snapshot = await collectCatalog(source, ingredients);
    expect(snapshot.failedCategories).toBe(1);
    expect(snapshot.products).toHaveLength(3);
    expect(snapshot.products[0].details).not.toBeNull();
  });

  it('does not request details that are already known', async () => {
    await collectCatalog(source, ingredients, new Set(['1', '2', '3']));
    expect(requested.some((u) => u.pathname.endsWith('/product-detail'))).toBe(false);
  });
});

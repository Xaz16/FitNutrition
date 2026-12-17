import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MAGNIT_IZHEVSK, MagnitSource } from '../src/prices/catalog/magnit-source.js';
import { SourceBlockedError } from '../src/prices/catalog/catalog-source.js';
import { magnitPage } from './magnit-page.js';

const DEFAULT_STORE = '992301';
const storeOf = (req: IncomingMessage) => req.headers.cookie?.match(/shopCode=(\d+)/)?.[1] ?? DEFAULT_STORE;

describe('Magnit catalog over HTTP', () => {
  let server: Server;
  let site: string;
  let status = 200;
  let honoursStoreChoice = true;

  beforeAll(async () => {
    server = createServer((req, res) => {
      const store = honoursStoreChoice ? storeOf(req) : DEFAULT_STORE;
      const good = {
        id: '1',
        title: 'Картофель',
        link: '/product/1-kartofel',
        price: store === DEFAULT_STORE ? '99.98' : '98',
        quantity: 5000,
        weighted: { isWeighted: true, step: 2000 },
      };
      const city = store === DEFAULT_STORE ? 'Краснодар' : 'Ижевск';
      res.writeHead(status);
      if (req.url!.startsWith('/webgate/')) {
        res.end(JSON.stringify({ address: `г ${city}, д 1`, externalId: { storeCode: store } }));
      } else if (req.url!.startsWith('/catalog/')) {
        res.end(
          magnitPage({
            [`category-trees:${store}:express:3`]: true,
            'magnit:goods-search:1': { goods: [good], pagination: { total: 1 } },
          }),
        );
      } else {
        res.end(magnitPage({ 'magnit:goods-detail:1': { id: '1', storeCode: store, details: [] } }));
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  });
  beforeEach(() => {
    status = 200;
    honoursStoreChoice = true;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  const source = () => new MagnitSource(MAGNIT_IZHEVSK, site, 0);

  it('asks for the Izhevsk store and gets its price', async () => {
    expect((await source().outlet()).store).toContain('Ижевск');
    const [product] = await source().category('63993');
    expect(product).toMatchObject({ priceRub: 98, weightedPack: { size: 2000, unit: 'G' } });
    await expect(source().details(product)).resolves.toMatchObject({ netGrams: null });
  });

  it('rejects prices when the site answers for its default store', async () => {
    honoursStoreChoice = false;
    await expect(source().outlet()).rejects.toThrow('не подтверждён');
    await expect(source().category('63993')).rejects.toThrow('другому магазину');
    await expect(source().details({ externalId: '1', url: 'https://magnit.ru/product/1-kartofel' })).rejects.toThrow(
      'другому магазину',
    );
  });

  it('stops when the site blocks requests', async () => {
    status = 429;
    await expect(source().category('63993')).rejects.toBeInstanceOf(SourceBlockedError);
  });
});

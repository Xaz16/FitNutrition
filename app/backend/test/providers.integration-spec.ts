import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { HttpPriceProvider } from '../src/prices/price-provider.js';
import { OllamaAdvisor } from '../src/ai/ollama-advisor.js';
import type { AdvisorInput } from '../src/ai/ai-advisor.js';

// Transport integration, independent of PostgreSQL and external credentials.
describe('provider HTTP integration', () => {
  let server: Server;
  let baseUrl: string;
  let status: number;
  let body: unknown;
  let receivedAuthorization: string | undefined;
  const input: AdvisorInput = {
    norm: { kcal: 2000, proteinG: 150, fatG: 67, carbsG: 200 },
    days: [{ dayIndex: 0 } as AdvisorInput['days'][number]],
    catalogDishIds: [1],
  };

  beforeAll(async () => {
    server = createServer((req, res) => {
      receivedAuthorization = req.headers.authorization;
      req.resume();
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  beforeEach(() => {
    status = 200;
    receivedAuthorization = undefined;
  });

  it('loads a real HTTP response and forwards the configured bearer credential', async () => {
    body = {
      city: 'Ижевск',
      chainCode: 'lenta',
      store: 'fixture',
      sourceUrl: baseUrl,
      observedAt: '2026-01-01T10:00:00Z',
      offers: [{ ingredientId: 1, externalId: 'sku', title: 'Рис', packSize: 500, packUnit: 'G', priceRub: 100, inStock: true }],
    };
    expect((await new HttpPriceProvider(baseUrl, 'fixture-token').load()).offers).toHaveLength(1);
    expect(receivedAuthorization).toBe('Bearer fixture-token');
  });
  it('rejects upstream HTTP failures', async () => {
    status = 503;
    body = { error: 'unavailable' };
    await expect(new HttpPriceProvider(baseUrl).load()).rejects.toThrow('HTTP 503');
  });
  it('rejects malformed successful price responses', async () => {
    body = { city: 'Ижевск', offers: [] };
    await expect(new HttpPriceProvider(baseUrl).load()).rejects.toThrow();
  });
  it('adapts a model response into three application recommendations', async () => {
    body = {
      message: {
        content: JSON.stringify({
          recommendations: Array.from({ length: 3 }, (_, i) => ({ dayIndex: 0, dishId: 1, text: `Совет ${i}` })),
        }),
      },
    };
    expect(await new OllamaAdvisor(baseUrl, 'fixture-model').recommend(input)).toHaveLength(3);
  });
  it('rejects unknown dishes returned by the model', async () => {
    body = {
      message: {
        content: JSON.stringify({
          recommendations: Array.from({ length: 3 }, () => ({ dayIndex: 0, dishId: 999, text: 'Неизвестное блюдо' })),
        }),
      },
    };
    await expect(new OllamaAdvisor(baseUrl, 'fixture-model').recommend(input)).rejects.toThrow('корректный');
  });
  it('rejects unknown days returned by the model', async () => {
    body = {
      message: {
        content: JSON.stringify({
          recommendations: Array.from({ length: 3 }, () => ({ dayIndex: 31, dishId: null, text: 'Неизвестный день' })),
        }),
      },
    };
    await expect(new OllamaAdvisor(baseUrl, 'fixture-model').recommend(input)).rejects.toThrow();
  });
  it('propagates a model outage without producing a rules answer', async () => {
    status = 503;
    body = {};
    await expect(new OllamaAdvisor(baseUrl, 'fixture-model').recommend(input)).rejects.toThrow();
  });
});

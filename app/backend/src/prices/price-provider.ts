import { readFile } from 'node:fs/promises';
import { z } from 'zod';

export const priceSnapshotSchema = z.object({
  city: z.string().trim().min(1).max(100),
  chainCode: z.string().min(1).max(50),
  store: z.string().min(1).max(200),
  sourceUrl: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value);
    return (
      !url.password &&
      !url.username &&
      (!url.search || (url.hostname === 'magnit.ru' && url.search === '?shopCode=180042&shopType=1')) &&
      !url.hash
    );
  }),
  observedAt: z.iso.datetime({ offset: true }),
  offers: z
    .array(
      z.object({
        ingredientId: z.number().int().positive(),
        externalId: z.string().min(1).max(200),
        title: z.string().trim().min(1).max(300),
        packSize: z.number().positive().multipleOf(0.1).max(999999),
        packUnit: z.enum(['G', 'ML', 'PCS']),
        priceRub: z.number().positive().multipleOf(0.01).max(99999999),
        inStock: z.boolean(),
      }),
    )
    .min(1)
    .max(10000),
});

export type PriceSnapshot = z.infer<typeof priceSnapshotSchema>;

// GoF Template Method: every transport follows the same validation pipeline.
export abstract class PriceProvider {
  protected abstract read(): Promise<unknown>;

  async load(now = new Date()): Promise<PriceSnapshot> {
    const snapshot = priceSnapshotSchema.parse(await this.read());
    if (new Date(snapshot.observedAt).getTime() > now.getTime() + 60000) {
      throw new Error('Дата цены находится в будущем');
    }
    const ids = snapshot.offers.map((offer) => offer.ingredientId);
    if (new Set(ids).size !== ids.length) {
      throw new Error('В снимке повторяются ингредиенты');
    }
    return snapshot;
  }
}

export class FilePriceProvider extends PriceProvider {
  constructor(private readonly file: string) {
    super();
  }
  protected async read(): Promise<unknown> {
    const text = await readFile(this.file, 'utf8');
    if (Buffer.byteLength(text) > 2_000_000) throw new Error('Снимок превышает 2 МБ');
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  }
}

export class HttpPriceProvider extends PriceProvider {
  constructor(
    private readonly url: string,
    private readonly token?: string,
  ) {
    super();
    const parsed = new URL(url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    if (parsed.username || parsed.password || (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:'))) {
      throw new Error('Для внешнего источника требуется HTTPS без пароля в URL');
    }
  }

  protected async read(): Promise<unknown> {
    const response = await fetch(this.url, {
      headers: { Accept: 'application/json', ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`Источник цен вернул HTTP ${response.status}`);
    if (!response.body) throw new Error('Источник цен вернул пустой ответ');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2_000_000) throw new Error('Снимок превышает 2 МБ');
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
}

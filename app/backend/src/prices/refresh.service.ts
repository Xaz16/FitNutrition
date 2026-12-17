import { Injectable, Logger, type OnModuleDestroy, type OnApplicationBootstrap } from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import { PrismaService } from '../prisma/prisma.service.js';
import { catalog, MagnitProvider, type Item } from './magnit.js';
import { pages, TauProvider } from './taumart.js';
import { importPrices } from './import-prices.js';
import type { PriceProvider } from './price-provider.js';
import { AuchanSource } from './catalog/auchan-source.js';
import type { CatalogSource } from './catalog/catalog-source.js';
import { refreshCatalog } from './catalog/refresh-catalog.js';

const hour = 3600000;
export function isDue(now: Date, last: Date | null) {
  return !last || now.getTime() - last.getTime() >= 24 * hour;
}

@Injectable()
export class RefreshService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;
  private closed = false;
  private log = new Logger('Prices');
  private readonly catalogs: Record<'auchan', CatalogSource> = { auchan: new AuchanSource() };
  constructor(private db: PrismaService) {}
  onApplicationBootstrap() {
    if (process.env.PRICE_DATA_MODE === 'demo' || process.env.PRICE_AUTO_REFRESH !== '1' || process.env.NODE_ENV === 'test')
      return;
    const check = () => {
      void this.run().catch(() => this.log.warn('Не удалось запустить обновление цен'));
    };
    this.timer = setInterval(check, hour);
    this.timer.unref();
    check();
  }
  onModuleDestroy() {
    this.closed = true;
    clearInterval(this.timer);
  }
  async run() {
    if (this.busy || this.closed) return;
    this.busy = true;
    try {
      const startedAt = new Date();
      const claimed = await this.db.$transaction(
        async (tx) => {
          const last = await tx.priceRefresh.findFirst({ orderBy: { startedAt: 'desc' } });
          const oldest = await tx.product.findFirst({
            where: { city: 'Ижевск', sourceKind: 'external', chainCode: { in: ['magnit', 'taumart'] } },
            orderBy: { priceUpdatedAt: 'asc' },
          });
          if (!isDue(startedAt, last?.startedAt ?? oldest?.priceUpdatedAt ?? null)) return false;
          await tx.priceRefresh.deleteMany({ where: { startedAt: { lt: new Date(+startedAt - 7 * 24 * hour) } } });
          await tx.priceRefresh.create({ data: { startedAt } });
          return true;
        },
        { isolationLevel: 'Serializable' },
      );
      if (!claimed) return;
      const ids = new Map((await this.db.ingredient.findMany()).map((i) => [i.name, i.id]));
      const stats = { auchan: 0, magnit: 0, taumart: 0, failures: 0 };
      for (const [chain, source] of Object.entries(this.catalogs) as ['auchan', CatalogSource][]) {
        try {
          const result = await refreshCatalog(this.db, source);
          stats[chain] = result.products;
          stats.failures += result.failedCategories;
        } catch (error) {
          stats.failures++;
          this.log.warn(`${chain}: ${error instanceof Error ? error.message : 'ошибка обновления'}`);
        }
        if (this.closed) return;
      }
      const collect = async (chain: 'magnit' | 'taumart', sources: [PriceProvider, number][]) => {
        for (const [source, expected] of sources) {
          if (this.closed) return;
          try {
            const result = await importPrices(this.db, source);
            stats[chain] += result.count;
            if (result.count < expected) stats.failures++;
          } catch (e) {
            stats.failures++;
            this.log.warn(`${chain}: ${e instanceof Error ? e.message.split('\n')[0] : 'ошибка обновления'}`);
            if (e instanceof Error && /^HTTP (403|429)$/.test(e.message)) break;
          }
          await delay(1100);
        }
      };
      await collect(
        'taumart',
        Object.entries(pages).map(([p, map]) => [new TauProvider(p, ids), Object.keys(map).length]),
      );
      await collect(
        'magnit',
        (Object.keys(catalog) as Item[]).map((item) => [new MagnitProvider(item, ids.get(item) ?? 0), 1]),
      );
      if (!this.closed) await this.db.priceRefresh.update({ where: { startedAt }, data: { ...stats, finishedAt: new Date() } });
    } finally {
      this.busy = false;
    }
  }
}

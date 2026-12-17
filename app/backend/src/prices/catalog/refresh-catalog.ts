import type { PrismaClient } from '../../generated/prisma/client.js';
import { collectCatalog } from './catalog-snapshot.js';
import type { CatalogSource } from './catalog-source.js';
import { loadCatalogIngredients, saveCatalog } from './save-catalog.js';

export async function refreshCatalog(prisma: PrismaClient, source: CatalogSource) {
  const { chainCode, city } = await source.outlet();
  const detailed = await prisma.storeProduct.findMany({
    where: { chainCode, city, detailsAt: { not: null } },
    select: { externalId: true },
  });
  const known = new Set(detailed.map((row) => row.externalId));
  return saveCatalog(prisma, await collectCatalog(source, await loadCatalogIngredients(prisma), known));
}

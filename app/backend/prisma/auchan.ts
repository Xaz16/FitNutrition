import { parseAuchan, readReferences } from '../src/prices/reference.js';
import { writeFile, rename } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
const rows = (await readReferences()).filter((r) => r.chain === 'Ашан').map(({ localAvailability, pricePerUnit, ...r }) => r);
const file = 'prisma/prices/auchan.json';
let updated = 0;
for (const [index, row] of rows.entries()) {
  try {
    const response = await fetch('https://www.auchan.ru/v1/search?merchantId=3&page=1&perPage=10', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: row.ingredient }),
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if ([401, 403, 429].includes(response.status)) {
      console.warn('HTTP', response.status);
      break;
    }
    if (!response.ok) throw Error('Ошибка запроса');
    const data = (await response.json()) as { items: { products?: { productId: number }[] }[] };
    const item = data.items.flatMap((x) => x.products ?? []).find((x) => x.productId === row.sku);
    const next = parseAuchan(item, row.sku!, row.ingredient, new Date().toISOString().slice(0, 10));
    if (next.unit !== row.unit || next.url !== row.url) throw Error('Изменилась карточка');
    rows[index] = next;
    updated++;
  } catch {
    console.warn('Сохранена предыдущая цена:', row.ingredient);
  }
  await delay(1200);
}
if (updated) {
  await writeFile(file + '.tmp', JSON.stringify(rows, null, 2) + '\n');
  await rename(file + '.tmp', file);
}
console.log('Обновлено', updated, 'из', rows.length);
if (updated !== rows.length) process.exitCode = 1;

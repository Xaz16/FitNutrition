const PAYLOAD = /<script[^>]*\bdata-nuxt-data=[^>]*>([\s\S]*?)<\/script>/;

export function readNuxtData(html: string): Record<string, unknown> {
  const json = html.match(PAYLOAD)?.[1];
  if (!json) throw new Error('На странице нет данных товара');
  const cells: unknown = JSON.parse(json);
  if (!Array.isArray(cells)) throw new Error('Неизвестный формат данных страницы');
  const revived = new Map<number, unknown>();

  const revive = (index: unknown): unknown => {
    if (typeof index !== 'number' || index < 0) return null;
    if (revived.has(index)) return revived.get(index);
    const cell: unknown = cells[index];
    if (Array.isArray(cell)) {
      if (typeof cell[0] === 'string') return revive(cell[1]);
      const list: unknown[] = [];
      revived.set(index, list);
      for (const item of cell) list.push(revive(item));
      return list;
    }
    if (cell !== null && typeof cell === 'object') {
      const object: Record<string, unknown> = {};
      revived.set(index, object);
      for (const [key, item] of Object.entries(cell)) object[key] = revive(item);
      return object;
    }
    return cell;
  };

  const root = revive(0) as { data?: Record<string, unknown> } | null;
  if (!root?.data) throw new Error('Неизвестный формат данных страницы');
  return root.data;
}

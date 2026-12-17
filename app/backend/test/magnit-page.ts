export function magnitPage(data: Record<string, unknown>): string {
  const cells: unknown[] = [];
  const add = (value: unknown): number => {
    const index = cells.push(null) - 1;
    if (Array.isArray(value)) cells[index] = value.map(add);
    else if (value !== null && typeof value === 'object') {
      cells[index] = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, add(item)]));
    } else cells[index] = value;
    return index;
  };
  cells.push(['ShallowReactive', 1]);
  add({ data });
  return `<html><script type="application/json" data-nuxt-data="nuxt-app">${JSON.stringify(cells)}</script></html>`;
}

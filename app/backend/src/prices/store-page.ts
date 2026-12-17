export async function storePage(sourceUrl: string) {
  const response = await fetch(sourceUrl, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const parts: Uint8Array[] = [];
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Пустой ответ');
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4_000_000) throw new Error('Слишком большая карточка');
      parts.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(parts).toString('utf8');
}

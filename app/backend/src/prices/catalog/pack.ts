import type { Unit } from '../../domain/shopping-list.js';

export interface Pack {
  size: number;
  unit: Unit;
}

const PACK = /(?:(\d+)\s*(?:пак)?\s*[хx×*]\s*)?(\d+(?:[.,]\d+)?)\s*(кг|гр|г|мл|л|шт)\.?(?:\s+в ассортименте)?\s*$/iu;
const SCALE: Record<string, [number, Unit]> = {
  кг: [1000, 'G'],
  гр: [1, 'G'],
  г: [1, 'G'],
  л: [1000, 'ML'],
  мл: [1, 'ML'],
  шт: [1, 'PCS'],
};

const tenth = (value: number) => Math.round(value * 10) / 10;

export function parsePack(text: string | null | undefined): Pack | null {
  const match = text?.trim().match(PACK);
  if (!match) return null;
  const [scale, unit] = SCALE[match[3].toLowerCase()];
  const size = tenth(Number(match[2].replace(',', '.')) * scale * Number(match[1] ?? 1));
  return size > 0 ? { size, unit } : null;
}

export function packInUnit(pack: Pack, unit: Unit, gramsPerMl?: number): Pack | null {
  if (pack.unit === unit) return pack;
  if (!gramsPerMl) return null;
  if (pack.unit === 'G' && unit === 'ML') return { size: tenth(pack.size / gramsPerMl), unit };
  if (pack.unit === 'ML' && unit === 'G') return { size: tenth(pack.size * gramsPerMl), unit };
  return null;
}

export type PackResolution = { kind: 'known'; pack: Pack } | { kind: 'conflict' } | { kind: 'unknown' };

export function resolvePack(title: string, label: string | null | undefined, unit: Unit, gramsPerMl?: number): PackResolution {
  const declared = [parsePack(title), parsePack(label)].filter((p): p is Pack => p !== null);
  const exact = declared.filter((p) => p.unit === unit);
  if (exact.length === 2 && exact[0].size !== exact[1].size) return { kind: 'conflict' };
  const pack = exact[0] ?? declared.map((p) => packInUnit(p, unit, gramsPerMl)).find((p) => p !== null);
  return pack ? { kind: 'known', pack } : { kind: 'unknown' };
}

import type { Unit } from './shopping-list.js';

export interface BasketNeed {
  ingredientId: number;
  name: string;
  unit: Unit;
  quantity: number;
}

export interface ChainOffer {
  chainCode: string;
  ingredientId: number;
  title: string;
  packSize: number;
  packUnit: Unit;
  priceRub: number;
  inStock: boolean;
  priceUpdatedAt: Date;
  pinned?: boolean;
  externalId?: string;
  availablePacks?: number;
  source?: OfferSource;
}

export interface OfferSource {
  store: string;
  url: string | null;
  regularPriceRub: number | null;
  discountUntil: Date | null;
}

export interface BasketLine {
  ingredientId: number;
  name: string;
  title: string;
  packs: number;
  packSize: number;
  unit: Unit;
  costRub: number;
  priceUpdatedAt: Date;
  source?: OfferSource;
}

export interface ChainBasket {
  chainCode: string;
  totalRub: number;
  complete: boolean;
  lines: BasketLine[];
  missing: Array<{ ingredientId: number; name: string; reason: "unmapped" | "unavailable" }>;
  oldestPriceAt: Date | null;
  hasStalePrices: boolean;
}

export interface SplitSuggestion {
  chains: [string, string];
  totalRub: number;
  savingRub: number;
}

export function sharedItems(baskets:ChainBasket[]){
  const active=baskets.filter(b=>b.lines.length);
  if(active.length<2)return null;
  const items=active[0].lines.filter(l=>active.every(b=>b.lines.some(x=>x.ingredientId===l.ingredientId && x.unit===l.unit)));
  if(!items.length)return null;
  const stores=active.map(b=>{
    const lines=items.map(i=>b.lines.find(x=>x.ingredientId===i.ingredientId && x.unit===i.unit)!);
    return {chainCode:b.chainCode,lines,totalRub:roundRub(lines.reduce((sum,l)=>sum+l.costRub,0))};
  }).sort((a,b)=>a.totalRub-b.totalRub);
  return {stores,count:items.length,differenceRub:roundRub(stores[1].totalRub-stores[0].totalRub)};
}

export interface BasketComparison {
  shared:ReturnType<typeof sharedItems>;
  baskets: ChainBasket[];
  recommended: { chainCode: string; totalRub: number; savingVsNextRub: number | null } | null;
  split: SplitSuggestion | null;
}

export const STALE_PRICE_HOURS = 72;
export const DEFAULT_SPLIT_THRESHOLD_RUB = 200;

const roundRub = (value: number) => Math.round(value * 100) / 100;

export function packsNeeded(quantity: number, packSize: number): number {
  return Math.ceil(quantity / packSize - 1e-9);
}

function offerFor(offers: ChainOffer[], chainCode: string, need: BasketNeed): ChainOffer | undefined {
  const suitable = offers.filter(
    (o) =>
      o.chainCode === chainCode &&
      o.ingredientId === need.ingredientId &&
      o.packUnit === need.unit &&
      o.inStock,
  );
  const enough = suitable.filter((o) => packsNeeded(need.quantity, o.packSize) <= (o.availablePacks ?? Infinity));
  const cost = (o: ChainOffer) => packsNeeded(need.quantity, o.packSize) * o.priceRub;
  return (
    enough.find((o) => o.pinned) ??
    enough.reduce<ChainOffer | undefined>((best, o) => (best && cost(best) <= cost(o) ? best : o), undefined)
  );
}

function lineFor(need: BasketNeed, offer: ChainOffer): BasketLine {
  const packs = packsNeeded(need.quantity, offer.packSize);
  return {
    ingredientId: need.ingredientId,
    name: need.name,
    title: offer.title,
    packs,
    packSize: offer.packSize,
    unit: offer.packUnit,
    costRub: roundRub(packs * offer.priceRub),
    priceUpdatedAt: offer.priceUpdatedAt,
    ...(offer.source && { source: offer.source }),
  };
}

export function chainBasket(chainCode: string, needs: BasketNeed[], offers: ChainOffer[], now: Date): ChainBasket {
  const lines: BasketLine[] = [];
  const missing: ChainBasket['missing'] = [];
  for (const need of needs) {
    const offer = offerFor(offers, chainCode, need);
    if (offer) {
      lines.push(lineFor(need, offer));
    } else {
      const mapped = offers.some((o) => o.chainCode === chainCode && o.ingredientId === need.ingredientId && o.packUnit === need.unit);
      missing.push({ ingredientId: need.ingredientId, name: need.name, reason: mapped ? 'unavailable' : 'unmapped' });
    }
  }
  const oldest = lines.reduce<Date | null>(
    (min, l) => (min === null || l.priceUpdatedAt < min ? l.priceUpdatedAt : min),
    null,
  );
  return {
    chainCode,
    totalRub: roundRub(lines.reduce((sum, l) => sum + l.costRub, 0)),
    complete: missing.length === 0,
    lines,
    missing,
    oldestPriceAt: oldest,
    hasStalePrices: oldest !== null && now.getTime() - oldest.getTime() > STALE_PRICE_HOURS * 3600_000,
  };
}

export function recommend(baskets: ChainBasket[]): BasketComparison['recommended'] {
  const complete = baskets.filter((b) => b.complete).sort((a, b) => a.totalRub - b.totalRub);
  const [best, next] = complete;
  if (!best) {
    return null;
  }
  return {
    chainCode: best.chainCode,
    totalRub: best.totalRub,
    savingVsNextRub: next ? roundRub(next.totalRub - best.totalRub) : null,
  };
}

export function bestSplit(
  chainCodes: string[],
  needs: BasketNeed[],
  offers: ChainOffer[],
  bestSingleRub: number,
  thresholdRub = DEFAULT_SPLIT_THRESHOLD_RUB,
): SplitSuggestion | null {
  let best: SplitSuggestion | null = null;
  for (let i = 0; i < chainCodes.length; i++) {
    for (let j = i + 1; j < chainCodes.length; j++) {
      const pair: [string, string] = [chainCodes[i], chainCodes[j]];
      let total = 0;
      let complete = true;
      for (const need of needs) {
        const costs = pair
          .map((code) => offerFor(offers, code, need))
          .filter((o): o is ChainOffer => o !== undefined)
          .map((o) => lineFor(need, o).costRub);
        if (costs.length === 0) {
          complete = false;
          break;
        }
        total += Math.min(...costs);
      }
      if (complete && (best === null || total < best.totalRub)) {
        best = { chains: pair, totalRub: roundRub(total), savingRub: roundRub(bestSingleRub - total) };
      }
    }
  }
  return best && best.savingRub >= thresholdRub ? best : null;
}

export function compareBaskets(
  chainCodes: string[],
  needs: BasketNeed[],
  offers: ChainOffer[],
  now: Date,
): BasketComparison {
  const baskets = chainCodes.map((code) => chainBasket(code, needs, offers, now));
  const recommended = needs.length ? recommend(baskets) : null;
  const split = recommended ? bestSplit(chainCodes, needs, offers, recommended.totalRub) : null;
  return { baskets, recommended, split, shared:sharedItems(baskets) };
}

export function budgetVerdict(budgetRub: number, forecastRub: number | null, preliminary: boolean) {
  if (forecastRub === null) return { budgetRub, forecastRub: null, overBudgetRub: null, remainingRub: null, preliminary: true };
  const diff = roundRub(forecastRub - budgetRub);
  return {
    budgetRub,
    forecastRub,
    overBudgetRub: diff > 0 ? diff : 0,
    remainingRub: diff <= 0 ? -diff : 0,
    preliminary,
  };
}

import { AUCHAN_RULES } from './auchan-rules.js';
import { MAGNIT_RULES } from './magnit-rules.js';

export interface IngredientRule {
  categories: string[];
  include: RegExp;
  exclude?: RegExp;
  gramsPerMl?: number;
  minPackSize?: number;
}

const RULES_BY_CHAIN: Record<string, Record<string, IngredientRule>> = {
  auchan: AUCHAN_RULES,
  magnit: MAGNIT_RULES,
};

export function rulesFor(chainCode: string): Record<string, IngredientRule> {
  const rules = RULES_BY_CHAIN[chainCode];
  if (!rules) throw new Error(`Нет правил сопоставления для сети ${chainCode}`);
  return rules;
}

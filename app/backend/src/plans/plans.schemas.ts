import { z } from 'zod';
import { PLAN_DAYS } from '../domain/plan-generator.js';

const daysMessage = `Срок рациона — от ${PLAN_DAYS.min} до ${PLAN_DAYS.max} дней`;

export const createPlanSchema = z.object({
  startDate: z.iso.date('Укажите дату начала'),
  days: z.number('Укажите срок').int().min(PLAN_DAYS.min, daysMessage).max(PLAN_DAYS.max, daysMessage),
  budgetRub: z.number('Бюджет должен быть числом').positive('Бюджет должен быть больше нуля').max(1_000_000).optional(),
});

export const replaceMealSchema = z.object({
  dishId: z.number().int().positive(),
});

export const shoppingMarkSchema = z
  .object({
    bought: z.boolean().optional(),
    atHomeQty: z.number().min(0, 'Количество не может быть отрицательным').max(100_000).optional(),
  })
  .refine((v) => v.bought !== undefined || v.atHomeQty !== undefined, 'Нечего обновлять');

export const budgetSchema = z.object({
  budgetRub: z.number('Бюджет должен быть числом').positive('Бюджет должен быть больше нуля').max(1_000_000),
});

export const planId = z.uuid();
export const mealId = z.uuid();
export const ingredientId = z.coerce.number().int().positive();

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type ReplaceMealInput = z.infer<typeof replaceMealSchema>;
export type ShoppingMarkInput = z.infer<typeof shoppingMarkSchema>;
export type BudgetInput = z.infer<typeof budgetSchema>;

export const choiceSchema = z.object({
  chainCode: z.string().trim().min(1).max(50),
  ingredientId: z.number().int().positive(),
  offer: z.union([z.object({ externalId: z.string().trim().min(1).max(200) }).strict(), z.object({
    title: z.string().trim().min(1).max(200),
    packSize: z.number().positive().multipleOf(0.1).max(999999),
    priceRub: z.number().positive().multipleOf(0.01).max(99999999),
  }).strict()]).nullable(),
});
export type ChoiceInput = z.infer<typeof choiceSchema>;

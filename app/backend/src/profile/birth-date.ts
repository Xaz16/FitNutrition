import { z } from 'zod';

export function ageOn(birthDate: Date, today = new Date()): number {
  const birthMonth = birthDate.getUTCMonth();
  const currentMonth = today.getUTCMonth();
  const beforeBirthday = currentMonth < birthMonth ||
    (currentMonth === birthMonth && today.getUTCDate() < birthDate.getUTCDate());
  return today.getUTCFullYear() - birthDate.getUTCFullYear() - Number(beforeBirthday);
}

export const parseBirthDate = (value: string): Date => new Date(value + 'T00:00:00Z');

export const birthDateSchema = z.iso.date('Укажите корректную дату рождения').refine((value) => {
  const age = ageOn(parseBirthDate(value));
  return age >= 14 && age <= 100;
}, 'По дате рождения возраст должен быть от 14 до 100 лет');

export function birthDateView(value: Date | null): string | null {
  return value?.toISOString().slice(0, 10) ?? null;
}

import { ageOn, birthDateSchema, parseBirthDate } from './birth-date.js';

it('updates the displayed age on the calendar birthday', () => {
  const birthDate = parseBirthDate('2000-06-15');
  expect(ageOn(birthDate, parseBirthDate('2026-06-14'))).toBe(25);
  expect(ageOn(birthDate, parseBirthDate('2026-06-15'))).toBe(26);
});

it('rejects invalid calendar dates and dates in the future', () => {
  expect(birthDateSchema.safeParse('2001-02-29').success).toBe(false);
  expect(birthDateSchema.safeParse('2099-06-15').success).toBe(false);
});

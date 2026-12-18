import { z } from 'zod';
import { birthDateSchema } from '../profile/birth-date.js';

export const credentialsSchema = z.object({
  email: z.email('Некорректный формат email').transform((v) => v.trim().toLowerCase()),
  password: z.string().min(8, 'Пароль должен быть не короче 8 символов').max(128),
});

export const registrationSchema = credentialsSchema.extend({ birthDate: birthDateSchema });
export type RegistrationInput = z.infer<typeof registrationSchema>;
export type Credentials = z.infer<typeof credentialsSchema>;

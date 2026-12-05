import { z } from 'zod';
import { idSchema, isoDateSchema, uuidSchema } from './common';
import { roleSchema } from './users';

export const allowedEmailSchema = z.object({
  id: uuidSchema,
  email: z.email(),
  role: roleSchema,
  addedBy: idSchema.nullable(),
  createdAt: isoDateSchema,
});
export type AllowedEmail = z.infer<typeof allowedEmailSchema>;

export const createAllowedEmailInputSchema = z.object({
  // Normaliza antes de validar: espaços e maiúsculas são comuns ao colar um e-mail.
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: roleSchema.default('user'),
});
export type CreateAllowedEmailInput = z.input<typeof createAllowedEmailInputSchema>;

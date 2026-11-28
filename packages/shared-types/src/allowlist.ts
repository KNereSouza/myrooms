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
  email: z.email().transform((v) => v.toLowerCase().trim()),
  role: roleSchema.default('user'),
});
export type CreateAllowedEmailInput = z.input<typeof createAllowedEmailInputSchema>;

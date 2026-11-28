import { z } from 'zod';

/** Identificador opaco (Better Auth usa strings; tabelas próprias usam UUID). */
export const idSchema = z.string().min(1);
export const uuidSchema = z.uuid();
export const isoDateSchema = z.iso.datetime({ offset: true });
/** Dados binários transportados como Base64 (chaves, IVs, ciphertext). */
export const base64Schema = z.base64();

export const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

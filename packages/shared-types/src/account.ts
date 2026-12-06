import { z } from 'zod';
import { idSchema, isoDateSchema } from './common';

/**
 * Uma sessão ativa da conta (um aparelho conectado). **Nunca** inclui o token: ele é o cookie de
 * sessão e não pode chegar ao cliente (só o que o próprio cookie já carrega).
 */
export const accountSessionSchema = z.object({
  id: idSchema,
  /** `true` na sessão do cookie que fez a chamada ("este aparelho"). */
  current: z.boolean(),
  /** IP visto pelo server (sem `::ffff:` na frente de IPv4). `null` se desconhecido. */
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: isoDateSchema,
  /** Último uso, com a precisão do `session.updateAge` do Better Auth. */
  lastSeenAt: isoDateSchema,
  expiresAt: isoDateSchema,
});
export type AccountSession = z.infer<typeof accountSessionSchema>;

export const accountSessionListSchema = z.array(accountSessionSchema);

/** Resposta de "encerrar todas as outras sessões". */
export const revokeOthersResultSchema = z.object({ revoked: z.number().int().min(0) });
export type RevokeOthersResult = z.infer<typeof revokeOthersResultSchema>;

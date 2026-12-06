import { z } from 'zod';
import { base64Schema, idSchema, isoDateSchema } from './common';

export const roleSchema = z.enum(['admin', 'user']);
export type Role = z.infer<typeof roleSchema>;

export const presenceStatusSchema = z.enum(['online', 'away', 'offline']);
export type PresenceStatus = z.infer<typeof presenceStatusSchema>;

/** O que o cliente pode escolher: `offline` é só a ausência de conexão (aparecer offline é v0.2+). */
export const settablePresenceSchema = z.enum(['online', 'away']);
export type SettablePresence = z.infer<typeof settablePresenceSchema>;

export const publicUserSchema = z.object({
  id: idSchema,
  name: z.string(),
  image: z.string().nullable(),
  publicKey: base64Schema.nullable(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

/**
 * Parâmetros do KDF gravados com o cofre: `pbkdf2-sha256$<iterações>`. O formato é conferido
 * aqui; os limites do protocolo (custo mínimo de cofre novo etc.) pelo `validateKeyUpload` do
 * `@myrooms/crypto-core`, que o servidor chama antes de gravar.
 */
export const keyParamsSchema = z
  .string()
  .regex(/^pbkdf2-sha256\$\d{1,9}$/, 'parâmetros de KDF inválidos');

export const meSchema = publicUserSchema.extend({
  email: z.email(),
  role: roleSchema,
  /** Cofre: chave privada ECDH cifrada com a chave derivada da frase-senha (PBKDF2). */
  encryptedPrivateKey: base64Schema.nullable(),
  keySalt: base64Schema.nullable(),
  /** `null` = cofre anterior ao versionamento (310.000 iterações) ou sem cofre. */
  keyParams: keyParamsSchema.nullable(),
  createdAt: isoDateSchema,
});
export type Me = z.infer<typeof meSchema>;

/** Upload inicial/rotação do material de chaves E2EE do usuário. */
export const uploadKeysInputSchema = z.object({
  publicKey: base64Schema,
  encryptedPrivateKey: base64Schema,
  keySalt: base64Schema,
  keyParams: keyParamsSchema,
});
export type UploadKeysInput = z.infer<typeof uploadKeysInputSchema>;

/**
 * Troca da frase-senha (`PUT /api/users/me/vault`): só o cofre muda. A chave pública não faz parte
 * do corpo (a identidade não muda por aqui), e qualquer campo a mais é recusado. O servidor só
 * grava se `currentEncryptedPrivateKey` ainda for o cofre atual (outro aparelho pode ter trocado).
 */
export const changeVaultInputSchema = z.strictObject({
  currentEncryptedPrivateKey: base64Schema,
  encryptedPrivateKey: base64Schema,
  keySalt: base64Schema,
  keyParams: keyParamsSchema,
});
export type ChangeVaultInput = z.infer<typeof changeVaultInputSchema>;

import { z } from 'zod';
import { base64Schema, idSchema, isoDateSchema } from './common';

export const roleSchema = z.enum(['admin', 'user']);
export type Role = z.infer<typeof roleSchema>;

export const presenceStatusSchema = z.enum(['online', 'away', 'offline']);
export type PresenceStatus = z.infer<typeof presenceStatusSchema>;

export const publicUserSchema = z.object({
  id: idSchema,
  name: z.string(),
  image: z.string().nullable(),
  publicKey: base64Schema.nullable(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const meSchema = publicUserSchema.extend({
  email: z.email(),
  role: roleSchema,
  /** Chave privada ECDH cifrada com a chave derivada do PIN mestre (PBKDF2). */
  encryptedPrivateKey: base64Schema.nullable(),
  keySalt: base64Schema.nullable(),
  createdAt: isoDateSchema,
});
export type Me = z.infer<typeof meSchema>;

/** Upload inicial/rotação do material de chaves E2EE do usuário. */
export const uploadKeysInputSchema = z.object({
  publicKey: base64Schema,
  encryptedPrivateKey: base64Schema,
  keySalt: base64Schema,
});
export type UploadKeysInput = z.infer<typeof uploadKeysInputSchema>;

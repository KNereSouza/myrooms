import { z } from 'zod';
import { base64Schema, idSchema, isoDateSchema, uuidSchema } from './common';

/** Mensagem persistida. O servidor só enxerga blobs cifrados (Zero-Knowledge). */
export const encryptedMessageSchema = z.object({
  id: uuidSchema,
  roomId: uuidSchema,
  senderId: idSchema,
  ciphertext: base64Schema,
  /** IV de 12 bytes do AES-256-GCM, em Base64. */
  iv: base64Schema,
  attachmentKey: z.string().nullable(),
  attachmentMetaEncrypted: base64Schema.nullable(),
  createdAt: isoDateSchema,
});
export type EncryptedMessage = z.infer<typeof encryptedMessageSchema>;

export const sendMessageInputSchema = z.object({
  roomId: uuidSchema,
  ciphertext: base64Schema.max(256_000),
  iv: base64Schema,
  attachmentKey: z.string().max(512).nullable().default(null),
  attachmentMetaEncrypted: base64Schema.max(8_192).nullable().default(null),
});
export type SendMessageInput = z.input<typeof sendMessageInputSchema>;

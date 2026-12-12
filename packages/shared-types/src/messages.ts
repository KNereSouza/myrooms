import { z } from 'zod';
import { base64Schema, idSchema, isoDateSchema, uuidSchema } from './common';
import { keyVersionSchema } from './rooms';

/** Texto claro de uma mensagem: até 4.000 caracteres (limite conferido no cliente, antes de cifrar). */
export const MESSAGE_MAX_CHARS = 4000;
/** O ciphertext cabe em 16 KB (Base64): sobra para o JSON e a tag do AES-GCM. */
export const CIPHERTEXT_MAX_CHARS = 16_384;
/** IV do AES-256-GCM: 12 bytes = 16 caracteres Base64. */
const ivSchema = base64Schema.length(16);

/** Mensagem persistida. O servidor só enxerga blobs cifrados (Zero-Knowledge). */
export const encryptedMessageSchema = z.object({
  id: uuidSchema,
  roomId: uuidSchema,
  senderId: idSchema,
  /** Versão da RoomKey que cifrou a mensagem. */
  keyVersion: keyVersionSchema,
  ciphertext: base64Schema,
  iv: ivSchema,
  attachmentKey: z.string().nullable(),
  attachmentMetaEncrypted: base64Schema.nullable(),
  createdAt: isoDateSchema,
});
export type EncryptedMessage = z.infer<typeof encryptedMessageSchema>;

/** O cliente escolhe o `id`: reenviar a mesma mensagem é idempotente. */
export const sendMessageInputSchema = z.strictObject({
  id: uuidSchema,
  roomId: uuidSchema,
  keyVersion: keyVersionSchema,
  ciphertext: base64Schema.min(1).max(CIPHERTEXT_MAX_CHARS),
  iv: ivSchema,
});
export type SendMessageInput = z.input<typeof sendMessageInputSchema>;

/** `before` é o id da mensagem mais antiga que o cliente já tem. */
export const messagesQuerySchema = z.strictObject({
  before: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

export const messagesPageSchema = z.object({
  messages: z.array(encryptedMessageSchema),
  /** Passe como `before` para a página anterior; `null` na última. */
  nextBefore: uuidSchema.nullable(),
});
export type MessagesPage = z.infer<typeof messagesPageSchema>;

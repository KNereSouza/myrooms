import { z } from 'zod';
import { uuidSchema } from './common';

/** Até 100 MiB por anexo (o AES-GCM é de uma passada: o arquivo cabe na memória ao cifrar). */
export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;

/** O blob cifrado é maior que o arquivo: IV de 12 bytes + tag GCM de 16. */
export const ATTACHMENT_BLOB_OVERHEAD_BYTES = 28;

/** Chave opaca do objeto no bucket: `rooms/<roomId>/<uuid>`, sem nome nem extensão. */
export const attachmentKeySchema = z
  .string()
  .regex(
    /^rooms\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'chave de anexo inválida',
  );

/** Pedido de URL assinada: enviar (`put`, tamanho do blob já cifrado, até 100 MiB de arquivo) ou baixar (`get`). */
export const presignInputSchema = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('put'),
    roomId: uuidSchema,
    size: z
      .number()
      .int()
      .positive()
      .max(MAX_ATTACHMENT_BYTES + ATTACHMENT_BLOB_OVERHEAD_BYTES),
  }),
  z.strictObject({ op: z.literal('get'), roomId: uuidSchema, key: attachmentKeySchema }),
]);
export type PresignInput = z.infer<typeof presignInputSchema>;

export const presignedUrlSchema = z.object({
  url: z.url(),
  key: z.string(),
  expiresAt: z.iso.datetime({ offset: true }),
  /** Cabeçalhos que o cliente precisa mandar na requisição (o `PUT` exige o tipo opaco). */
  headers: z.record(z.string(), z.string()),
});
export type PresignedUrl = z.infer<typeof presignedUrlSchema>;

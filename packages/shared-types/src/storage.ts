import { z } from 'zod';
import { uuidSchema } from './common';

export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;

export const presignUploadInputSchema = z.object({
  roomId: uuidSchema,
  /** Tamanho do blob já cifrado. */
  size: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
});
export type PresignUploadInput = z.infer<typeof presignUploadInputSchema>;

export const presignedUrlSchema = z.object({
  url: z.url(),
  key: z.string(),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type PresignedUrl = z.infer<typeof presignedUrlSchema>;

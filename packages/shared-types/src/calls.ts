import { z } from 'zod';
import { uuidSchema } from './common';

export const callTokenInputSchema = z.object({
  roomId: uuidSchema,
});
export type CallTokenInput = z.infer<typeof callTokenInputSchema>;

export const callTokenSchema = z.object({
  token: z.string(),
  url: z.string(),
});
export type CallToken = z.infer<typeof callTokenSchema>;

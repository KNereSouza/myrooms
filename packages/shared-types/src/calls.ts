import { z } from 'zod';
import { idSchema, uuidSchema } from './common';

/** Token de entrada na chamada: curto (o LiveKit só o usa para entrar). */
export const CALL_TOKEN_TTL_DEFAULT_SECONDS = 120;
export const CALL_TOKEN_TTL_MIN_SECONDS = 30;
export const CALL_TOKEN_TTL_MAX_SECONDS = 600;

/** O webhook do LiveKit é pequeno; acima disso é lixo (ou ataque) e o servidor recusa. */
export const CALL_WEBHOOK_MAX_BYTES = 64 * 1024;

/** Pedido de token: a sala e a versão da chave com que o cliente vai derivar a chave da chamada. */
export const callTokenInputSchema = z.strictObject({
  roomId: uuidSchema,
  keyVersion: z.number().int().min(1),
});
export type CallTokenInput = z.infer<typeof callTokenInputSchema>;

/** `url`: onde o cliente fala com o LiveKit (WebSocket); `token`: o JWT de entrada. */
export const callTokenSchema = z.object({
  url: z.url({ protocol: /^wss?$/ }),
  token: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type CallToken = z.infer<typeof callTokenSchema>;

/** Quem está na chamada de uma sala (ids de usuário, cada pessoa uma vez só). */
export const callParticipantsSchema = z
  .array(idSchema)
  .refine((ids) => new Set(ids).size === ids.length, 'participante repetido');

export const activeCallSchema = z.object({
  roomId: uuidSchema,
  participants: callParticipantsSchema,
});
export type ActiveCall = z.infer<typeof activeCallSchema>;

/** `GET /api/calls/active`: só as salas do usuário que têm gente na chamada. */
export const activeCallsSchema = z.object({ calls: z.array(activeCallSchema) });
export type ActiveCalls = z.infer<typeof activeCallsSchema>;

/** Por que o servidor encerrou a chamada: a chave da sala mudou, ou o grupo foi excluído. */
export const callEndReasonSchema = z.enum(['key_rotated', 'room_deleted']);
export type CallEndReason = z.infer<typeof callEndReasonSchema>;

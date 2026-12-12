import { z } from 'zod';
import { callEndReasonSchema, callParticipantsSchema } from './calls';
import { idSchema, uuidSchema } from './common';
import { friendshipSchema } from './friends';
import { encryptedMessageSchema, hasBothOrNoAttachment, sendMessageBaseSchema } from './messages';
import { roomSchema } from './rooms';
import { presenceStatusSchema, settablePresenceSchema } from './users';

/** Eventos cliente → servidor. */
export const clientWsEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping') }),
  sendMessageBaseSchema
    .extend({ type: z.literal('message.send') })
    .refine(hasBothOrNoAttachment, { message: 'anexo precisa da chave e dos metadados' }),
  z.object({ type: z.literal('typing'), roomId: uuidSchema }),
  z.object({ type: z.literal('presence.set'), status: settablePresenceSchema }),
]);
export type ClientWsEvent = z.infer<typeof clientWsEventSchema>;

/** Eventos servidor → cliente. */
export const serverWsEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pong') }),
  z.object({ type: z.literal('message.new'), message: encryptedMessageSchema }),
  z.object({ type: z.literal('typing'), roomId: uuidSchema, userId: idSchema }),
  z.object({
    type: z.literal('presence.update'),
    userId: idSchema,
    status: presenceStatusSchema,
  }),
  z.object({ type: z.literal('friendship.update'), friendship: friendshipSchema }),
  z.object({ type: z.literal('friendship.removed'), friendshipId: uuidSchema }),
  z.object({ type: z.literal('room.created'), room: roomSchema }),
  /** Membros ou chave da sala mudaram: busque a sala de novo. */
  z.object({ type: z.literal('room.updated'), roomId: uuidSchema }),
  /** Você não é mais membro: tire a sala da lista. */
  z.object({ type: z.literal('room.removed'), roomId: uuidSchema }),
  /** Quem está na chamada da sala mudou (lista vazia: a chamada acabou). */
  z.object({
    type: z.literal('call.updated'),
    roomId: uuidSchema,
    participants: callParticipantsSchema,
  }),
  /** O servidor encerrou a chamada (chave trocada ou grupo excluído). */
  z.object({ type: z.literal('call.ended'), roomId: uuidSchema, reason: callEndReasonSchema }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
    /** Em `STALE_KEY_VERSION`: a versão que vale agora. */
    currentKeyVersion: z.number().int().min(1).optional(),
  }),
]);
export type ServerWsEvent = z.infer<typeof serverWsEventSchema>;

/** Origem declarada pelo app mobile (React Native). Ver `isAllowedWsOrigin` no server. */
export const NATIVE_WS_ORIGIN = 'myrooms-mobile://app';

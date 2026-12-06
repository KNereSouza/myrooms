import { z } from 'zod';
import { idSchema, uuidSchema } from './common';
import { friendshipSchema } from './friends';
import { encryptedMessageSchema } from './messages';
import { roomSchema } from './rooms';
import { presenceStatusSchema, settablePresenceSchema } from './users';

/** Eventos cliente → servidor. */
export const clientWsEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('room.subscribe'), roomId: uuidSchema }),
  z.object({ type: z.literal('room.unsubscribe'), roomId: uuidSchema }),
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
  z.object({ type: z.literal('call.started'), roomId: uuidSchema, startedBy: idSchema }),
  z.object({ type: z.literal('call.ended'), roomId: uuidSchema }),
  z.object({ type: z.literal('error'), code: z.string(), message: z.string() }),
]);
export type ServerWsEvent = z.infer<typeof serverWsEventSchema>;

/** Origem declarada pelo app mobile (React Native). Ver `isAllowedWsOrigin` no server. */
export const NATIVE_WS_ORIGIN = 'myrooms-mobile://app';

import { z } from 'zod';
import { base64Schema, idSchema, isoDateSchema, uuidSchema } from './common';

export const roomTypeSchema = z.enum(['dm', 'group']);
export type RoomType = z.infer<typeof roomTypeSchema>;

export const roomSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(100).nullable(),
  type: roomTypeSchema,
  ownerId: idSchema,
  createdAt: isoDateSchema,
});
export type Room = z.infer<typeof roomSchema>;

export const roomMemberSchema = z.object({
  roomId: uuidSchema,
  userId: idSchema,
  /** RoomKey AES-256 cifrada para este membro (ECDH P-256 + AES-GCM). Nunca em claro. */
  encryptedRoomKey: base64Schema,
  joinedAt: isoDateSchema,
});
export type RoomMember = z.infer<typeof roomMemberSchema>;

export const memberKeyEnvelopeSchema = z.object({
  userId: idSchema,
  encryptedRoomKey: base64Schema,
});
export type MemberKeyEnvelope = z.infer<typeof memberKeyEnvelopeSchema>;

export const createRoomInputSchema = z
  .object({
    type: roomTypeSchema,
    name: z.string().min(1).max(100).nullable().default(null),
    /** Envelopes da RoomKey gerados no cliente, um por membro (inclui o criador). */
    members: z.array(memberKeyEnvelopeSchema).min(2).max(50),
  })
  .refine((v) => v.type === 'group' || v.members.length === 2, {
    message: 'DMs devem ter exatamente 2 membros',
    path: ['members'],
  });
export type CreateRoomInput = z.input<typeof createRoomInputSchema>;

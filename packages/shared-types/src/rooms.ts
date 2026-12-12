import { z } from 'zod';
import { base64Schema, idSchema, isoDateSchema, uuidSchema } from './common';

export const roomTypeSchema = z.enum(['dm', 'group']);
export type RoomType = z.infer<typeof roomTypeSchema>;

/** Versão da RoomKey: começa em 1 e sobe a cada mudança de membros. */
export const keyVersionSchema = z.number().int().min(1);

/** Envelope de RoomKey (ECIES): `version(1) || ephemeralPub(65) || iv(12) || chave(32) || tag(16)` = 126 bytes. */
export const ENVELOPE_BYTES = 126;
export const envelopeSchema = base64Schema.length(Math.ceil(ENVELOPE_BYTES / 3) * 4);

export const roomSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(100).nullable(),
  type: roomTypeSchema,
  ownerId: idSchema,
  keyVersion: keyVersionSchema,
  createdAt: isoDateSchema,
});
export type Room = z.infer<typeof roomSchema>;

export const roomMemberSchema = z.object({
  roomId: uuidSchema,
  userId: idSchema,
  joinedAt: isoDateSchema,
});
export type RoomMember = z.infer<typeof roomMemberSchema>;

/** RoomKey de uma versão, selada para um membro. Nunca em claro. */
export const roomKeyEnvelopeSchema = z.object({
  roomId: uuidSchema,
  userId: idSchema,
  keyVersion: keyVersionSchema,
  encryptedRoomKey: envelopeSchema,
});
export type RoomKeyEnvelope = z.infer<typeof roomKeyEnvelopeSchema>;

export const memberKeyEnvelopeSchema = z.object({
  userId: idSchema,
  encryptedRoomKey: envelopeSchema,
});
export type MemberKeyEnvelope = z.infer<typeof memberKeyEnvelopeSchema>;

/** Tamanho de um grupo: de 2 a 50 pessoas (contando o admin). */
export const GROUP_MEMBERS = { min: 2, max: 50 } as const;

/** Lista de membros com envelopes, sem repetir ninguém. */
const membersSchema = (min: number) =>
  z
    .array(memberKeyEnvelopeSchema)
    .min(min)
    .max(GROUP_MEMBERS.max)
    .refine((list) => new Set(list.map((m) => m.userId)).size === list.length, {
      message: 'membro repetido',
    });

const roomNameSchema = z.string().trim().min(1).max(100);

export const createRoomInputSchema = z
  .strictObject({
    type: roomTypeSchema,
    name: roomNameSchema.nullable().default(null),
    /** Envelopes da RoomKey v1 gerados no cliente, um por membro (inclui o criador). */
    members: membersSchema(2),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'dm' && v.members.length !== 2) {
      ctx.addIssue({
        code: 'custom',
        message: 'DMs devem ter exatamente 2 membros',
        path: ['members'],
      });
    }
    if (v.type === 'dm' && v.name !== null) {
      ctx.addIssue({ code: 'custom', message: 'DMs não têm nome', path: ['name'] });
    }
    if (v.type === 'group' && v.name === null) {
      ctx.addIssue({ code: 'custom', message: 'grupos precisam de nome', path: ['name'] });
    }
  });
export type CreateRoomInput = z.input<typeof createRoomInputSchema>;

/** Nova lista **completa** de membros, com os envelopes da versão nova (anterior + 1). */
export const changeMembersInputSchema = z.strictObject({
  keyVersion: keyVersionSchema.min(2),
  members: membersSchema(GROUP_MEMBERS.min),
});
export type ChangeMembersInput = z.infer<typeof changeMembersInputSchema>;

export const roomMemberSummarySchema = z.object({
  id: idSchema,
  name: z.string(),
  image: z.string().nullable(),
});
export type RoomMemberSummary = z.infer<typeof roomMemberSummarySchema>;

/** Item da lista de salas: nunca traz envelope nem texto. */
export const roomSummarySchema = roomSchema.extend({
  members: z.array(roomMemberSummarySchema),
  /** Mensagens de outras pessoas depois do marcador de leitura (no máximo 99). */
  unreadCount: z.number().int().min(0).max(99),
  lastMessageAt: isoDateSchema.nullable(),
});
export type RoomSummary = z.infer<typeof roomSummarySchema>;
export const roomListSchema = z.array(roomSummarySchema);

/** Sala aberta: membros com a chave pública (para selar a próxima chave) e os envelopes de quem pede. */
export const roomDetailSchema = roomSchema.extend({
  members: z.array(roomMemberSummarySchema.extend({ publicKey: base64Schema.nullable() })),
  keys: z.array(z.object({ keyVersion: keyVersionSchema, encryptedRoomKey: envelopeSchema })),
});
export type RoomDetail = z.infer<typeof roomDetailSchema>;

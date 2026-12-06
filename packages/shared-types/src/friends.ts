import { z } from 'zod';
import { idSchema, isoDateSchema, uuidSchema } from './common';
import { presenceStatusSchema, publicUserSchema } from './users';

export const friendshipStatusSchema = z.enum(['pending', 'accepted', 'blocked']);
export type FriendshipStatus = z.infer<typeof friendshipStatusSchema>;

export const friendshipSchema = z.object({
  id: uuidSchema,
  requesterId: idSchema,
  addresseeId: idSchema,
  status: friendshipStatusSchema,
  createdAt: isoDateSchema,
});
export type Friendship = z.infer<typeof friendshipSchema>;

export const sendFriendRequestInputSchema = z.object({
  /** Normalizado (sem espaços, minúsculas) igual no cliente e no servidor. */
  addresseeEmail: z.string().trim().toLowerCase().pipe(z.email()),
});
export type SendFriendRequestInput = z.infer<typeof sendFriendRequestInputSchema>;

export const respondFriendRequestInputSchema = z.object({
  action: z.enum(['accept', 'reject', 'block']),
});
export type RespondFriendRequestInput = z.infer<typeof respondFriendRequestInputSchema>;

/** Uma linha das listas de amizade: o outro usuário (só dados públicos) e quando a linha nasceu. */
export const friendshipViewSchema = z.object({
  id: uuidSchema,
  user: publicUserSchema,
  createdAt: isoDateSchema,
});
export type FriendshipView = z.infer<typeof friendshipViewSchema>;

/** Amigo aceito: traz também a presença atual. */
export const friendViewSchema = friendshipViewSchema.extend({
  presence: presenceStatusSchema,
});
export type FriendView = z.infer<typeof friendViewSchema>;

/** `GET /api/friends`: amigos, pedidos recebidos, pedidos enviados e bloqueados por mim. */
export const friendsListSchema = z.object({
  friends: z.array(friendViewSchema),
  incoming: z.array(friendshipViewSchema),
  outgoing: z.array(friendshipViewSchema),
  blocked: z.array(friendshipViewSchema),
});
export type FriendsList = z.infer<typeof friendsListSchema>;

import { z } from 'zod';
import { idSchema, isoDateSchema, uuidSchema } from './common';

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
  addresseeEmail: z.email(),
});
export type SendFriendRequestInput = z.infer<typeof sendFriendRequestInputSchema>;

export const respondFriendRequestInputSchema = z.object({
  action: z.enum(['accept', 'reject', 'block']),
});
export type RespondFriendRequestInput = z.infer<typeof respondFriendRequestInputSchema>;

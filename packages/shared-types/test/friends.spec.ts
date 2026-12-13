import { describe, expect, it } from 'vitest';
import {
  friendshipViewSchema,
  friendsListSchema,
  respondFriendRequestInputSchema,
  sendFriendRequestInputSchema,
} from '../src/friends';

const user = { id: 'u1', name: 'Bia', image: null, publicKey: null };
const view = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  user,
  createdAt: '2026-12-06T10:00:00Z',
};

describe('sendFriendRequestInputSchema', () => {
  it('aceita e-mail válido e recusa mal formado', () => {
    expect(
      sendFriendRequestInputSchema.safeParse({ addresseeEmail: 'bia@example.com' }).success,
    ).toBe(true);
    expect(sendFriendRequestInputSchema.safeParse({ addresseeEmail: 'bia' }).success).toBe(false);
  });
});

describe('sendFriendRequestInputSchema (normalização)', () => {
  it('apara espaços e põe em minúsculas', () => {
    const r = sendFriendRequestInputSchema.parse({ addresseeEmail: '  Bia@Example.COM ' });
    expect(r.addresseeEmail).toBe('bia@example.com');
  });
});

describe('respondFriendRequestInputSchema', () => {
  it.each(['accept', 'reject', 'block'])('aceita %s', (action) => {
    expect(respondFriendRequestInputSchema.safeParse({ action }).success).toBe(true);
  });
  it('recusa ação desconhecida', () => {
    expect(respondFriendRequestInputSchema.safeParse({ action: 'ban' }).success).toBe(false);
  });
});

describe('friendsListSchema', () => {
  it('aceita as quatro listas, com presença só nos amigos', () => {
    const list = {
      friends: [{ ...view, presence: 'online' }],
      incoming: [view],
      outgoing: [],
      blocked: [],
    };
    expect(friendsListSchema.safeParse(list).success).toBe(true);
  });

  it('exige presença em friends', () => {
    expect(
      friendsListSchema.safeParse({ friends: [view], incoming: [], outgoing: [], blocked: [] })
        .success,
    ).toBe(false);
  });

  it('nunca carrega e-mail nem cofre do outro usuário', () => {
    const parsed = friendshipViewSchema.parse({
      ...view,
      user: { ...user, email: 'x@example.com', encryptedPrivateKey: 'AAAA' },
    });
    expect(parsed.user).not.toHaveProperty('email');
    expect(parsed.user).not.toHaveProperty('encryptedPrivateKey');
  });
});

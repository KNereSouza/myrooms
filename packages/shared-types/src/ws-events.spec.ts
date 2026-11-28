import { describe, expect, it } from 'vitest';
import { createRoomInputSchema } from './rooms';
import { clientWsEventSchema } from './ws-events';

describe('clientWsEventSchema', () => {
  it('aceita evento válido', () => {
    const r = clientWsEventSchema.safeParse({
      type: 'room.subscribe',
      roomId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    });
    expect(r.success).toBe(true);
  });

  it('rejeita tipo desconhecido', () => {
    expect(clientWsEventSchema.safeParse({ type: 'hack' }).success).toBe(false);
  });
});

describe('createRoomInputSchema', () => {
  it('exige exatamente 2 membros em DMs', () => {
    const member = { userId: 'u1', encryptedRoomKey: 'AAAA' };
    const r = createRoomInputSchema.safeParse({
      type: 'dm',
      members: [member, { ...member, userId: 'u2' }, { ...member, userId: 'u3' }],
    });
    expect(r.success).toBe(false);
  });
});

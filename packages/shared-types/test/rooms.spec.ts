import { describe, expect, it } from 'vitest';
import {
  changeMembersInputSchema,
  createRoomInputSchema,
  envelopeSchema,
  GROUP_MEMBERS,
  roomDetailSchema,
  roomSchema,
  roomSummarySchema,
} from '../src/rooms';

/** Um envelope de RoomKey tem 126 bytes: 168 caracteres em Base64 (sem preenchimento). */
const ENV = 'A'.repeat(168);
const member = (userId: string) => ({ userId, encryptedRoomKey: ENV });
const ROOM_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const NOW = '2026-12-06T10:00:00Z';

describe('envelopeSchema', () => {
  it('aceita 126 bytes em Base64', () => {
    expect(envelopeSchema.safeParse(ENV).success).toBe(true);
  });

  it.each([
    ['curto', 'AAAA'],
    ['longo', 'A'.repeat(172)],
    ['não é Base64', `${'A'.repeat(167)}!`],
    ['vazio', ''],
  ])('recusa %s', (_name, value) => {
    expect(envelopeSchema.safeParse(value).success).toBe(false);
  });
});

describe('createRoomInputSchema', () => {
  it('DM com 2 membros, sem nome', () => {
    const r = createRoomInputSchema.safeParse({ type: 'dm', members: [member('a'), member('b')] });
    expect(r.success).toBe(true);
    expect(r.data?.name).toBeNull();
  });

  it('DM com 3 membros é recusada', () => {
    const r = createRoomInputSchema.safeParse({
      type: 'dm',
      members: [member('a'), member('b'), member('c')],
    });
    expect(r.success).toBe(false);
  });

  it('DM não aceita nome', () => {
    const r = createRoomInputSchema.safeParse({
      type: 'dm',
      name: 'casa',
      members: [member('a'), member('b')],
    });
    expect(r.success).toBe(false);
  });

  it('grupo exige nome', () => {
    const base = { type: 'group', members: [member('a'), member('b'), member('c')] };
    expect(createRoomInputSchema.safeParse(base).success).toBe(false);
    expect(createRoomInputSchema.safeParse({ ...base, name: '   ' }).success).toBe(false);
    expect(createRoomInputSchema.safeParse({ ...base, name: 'casa' }).success).toBe(true);
  });

  it('grupo aceita de 2 a 50 membros', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => member(`u${i}`));
    const group = (n: number) =>
      createRoomInputSchema.safeParse({ type: 'group', name: 'casa', members: many(n) });
    expect(group(1).success).toBe(false);
    expect(group(2).success).toBe(true);
    expect(group(50).success).toBe(true);
    expect(group(51).success).toBe(false);
  });

  it('membro repetido é recusado', () => {
    const r = createRoomInputSchema.safeParse({
      type: 'group',
      name: 'casa',
      members: [member('a'), member('a'), member('b')],
    });
    expect(r.success).toBe(false);
  });

  it('envelope fora do formato é recusado', () => {
    const r = createRoomInputSchema.safeParse({
      type: 'dm',
      members: [member('a'), { userId: 'b', encryptedRoomKey: 'AAAA' }],
    });
    expect(r.success).toBe(false);
  });

  it('nome aparado e com no máximo 100 caracteres', () => {
    const ok = createRoomInputSchema.safeParse({
      type: 'group',
      name: '  casa  ',
      members: [member('a'), member('b')],
    });
    expect(ok.data?.name).toBe('casa');
    const long = createRoomInputSchema.safeParse({
      type: 'group',
      name: 'x'.repeat(101),
      members: [member('a'), member('b')],
    });
    expect(long.success).toBe(false);
  });
});

describe('changeMembersInputSchema', () => {
  it('versão nova (a partir de 2) e a lista completa', () => {
    const r = changeMembersInputSchema.safeParse({
      keyVersion: 2,
      members: [member('a'), member('b')],
    });
    expect(r.success).toBe(true);
  });

  it.each([1, 0, -1, 1.5])('recusa keyVersion %s', (keyVersion) => {
    expect(
      changeMembersInputSchema.safeParse({ keyVersion, members: [member('a'), member('b')] })
        .success,
    ).toBe(false);
  });

  it('recusa membro repetido e campo a mais', () => {
    expect(
      changeMembersInputSchema.safeParse({
        keyVersion: 2,
        members: [member('a'), member('a')],
      }).success,
    ).toBe(false);
    expect(
      changeMembersInputSchema.safeParse({
        keyVersion: 2,
        members: [member('a'), member('b')],
        ownerId: 'x',
      }).success,
    ).toBe(false);
  });
});

describe('contratos de resposta', () => {
  const room = {
    id: ROOM_ID,
    name: 'casa',
    type: 'group',
    ownerId: 'a',
    keyVersion: 1,
    createdAt: NOW,
  };

  it('roomSchema leva a keyVersion', () => {
    expect(roomSchema.safeParse(room).success).toBe(true);
    expect(roomSchema.safeParse({ ...room, keyVersion: 0 }).success).toBe(false);
  });

  it('roomSummarySchema: membros públicos, não lidas de 0 a 99 e nenhum segredo', () => {
    const summary = {
      ...room,
      members: [{ id: 'a', name: 'Ana', image: null }],
      unreadCount: 3,
      lastMessageAt: null,
    };
    expect(roomSummarySchema.safeParse(summary).success).toBe(true);
    expect(roomSummarySchema.safeParse({ ...summary, unreadCount: 100 }).success).toBe(false);
    expect(roomSummarySchema.parse({ ...summary, encryptedRoomKey: ENV })).not.toHaveProperty(
      'encryptedRoomKey',
    );
  });

  it('roomDetailSchema: membros com chave pública e os envelopes de quem pede', () => {
    const detail = {
      ...room,
      members: [{ id: 'a', name: 'Ana', image: null, publicKey: 'AAAA' }],
      keys: [{ keyVersion: 1, encryptedRoomKey: ENV }],
    };
    expect(roomDetailSchema.safeParse(detail).success).toBe(true);
    expect(roomDetailSchema.safeParse({ ...detail, keys: [{ keyVersion: 1 }] }).success).toBe(
      false,
    );
  });
});

it('GROUP_MEMBERS: o piso e o teto dos grupos que os clientes usam', () => {
  expect(GROUP_MEMBERS).toEqual({ min: 2, max: 50 });
});

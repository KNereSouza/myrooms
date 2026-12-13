import { describe, expect, it } from 'vitest';
import { clientWsEventSchema, serverWsEventSchema } from '../src/ws-events';

describe('clientWsEventSchema', () => {
  it('aceita evento válido', () => {
    const r = clientWsEventSchema.safeParse({
      type: 'typing',
      roomId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    });
    expect(r.success).toBe(true);
  });

  it('aceita message.send com o corpo da mensagem cifrada', () => {
    const r = clientWsEventSchema.safeParse({
      type: 'message.send',
      id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
      roomId: '3b241101-e2bb-4255-8caf-4136c566a962',
      keyVersion: 1,
      ciphertext: 'AAAA',
      iv: 'AAAAAAAAAAAAAAAA',
    });
    expect(r.success).toBe(true);
  });

  it.each(['room.subscribe', 'room.unsubscribe'])('%s saiu do contrato', (type) => {
    expect(
      clientWsEventSchema.safeParse({ type, roomId: '7c9e6679-7425-40de-944b-e07fc1f90ae7' })
        .success,
    ).toBe(false);
  });

  it.each(['online', 'away'])('aceita presence.set %s', (status) => {
    expect(clientWsEventSchema.safeParse({ type: 'presence.set', status }).success).toBe(true);
  });

  it('recusa presence.set offline (aparecer offline fica fora do escopo)', () => {
    expect(clientWsEventSchema.safeParse({ type: 'presence.set', status: 'offline' }).success).toBe(
      false,
    );
  });

  it('rejeita tipo desconhecido', () => {
    expect(clientWsEventSchema.safeParse({ type: 'hack' }).success).toBe(false);
  });
});

describe('serverWsEventSchema', () => {
  it('aceita friendship.removed com o id da amizade', () => {
    const r = serverWsEventSchema.safeParse({
      type: 'friendship.removed',
      friendshipId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    });
    expect(r.success).toBe(true);
  });

  it('recusa friendship.removed sem UUID', () => {
    expect(
      serverWsEventSchema.safeParse({ type: 'friendship.removed', friendshipId: 'x' }).success,
    ).toBe(false);
  });

  it.each(['room.updated', 'room.removed'])('aceita %s com o id da sala', (type) => {
    const roomId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    expect(serverWsEventSchema.safeParse({ type, roomId }).success).toBe(true);
    expect(serverWsEventSchema.safeParse({ type, roomId: 'x' }).success).toBe(false);
  });

  it('error pode levar a versão atual da chave (STALE_KEY_VERSION)', () => {
    const r = serverWsEventSchema.safeParse({
      type: 'error',
      code: 'STALE_KEY_VERSION',
      message: 'x',
      currentKeyVersion: 3,
    });
    expect(r.success).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import {
  activeCallsSchema,
  CALL_TOKEN_TTL_DEFAULT_SECONDS,
  CALL_TOKEN_TTL_MAX_SECONDS,
  CALL_TOKEN_TTL_MIN_SECONDS,
  CALL_WEBHOOK_MAX_BYTES,
  callEndReasonSchema,
  callTokenInputSchema,
  callTokenSchema,
} from '../src/calls';
import { serverWsEventSchema } from '../src/ws-events';

const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('limites das chamadas (spec chamadas.md, contrato)', () => {
  it('token de 120 s por padrão, entre 30 s e 10 min; o webhook aceita até 64 KB', () => {
    expect(CALL_TOKEN_TTL_DEFAULT_SECONDS).toBe(120);
    expect(CALL_TOKEN_TTL_MIN_SECONDS).toBe(30);
    expect(CALL_TOKEN_TTL_MAX_SECONDS).toBe(600);
    expect(CALL_WEBHOOK_MAX_BYTES).toBe(64 * 1024);
  });
});

describe('callTokenInputSchema (item 1, 7 e 8)', () => {
  it('sala e a versão da chave que o cliente vai usar', () => {
    expect(callTokenInputSchema.parse({ roomId: ROOM, keyVersion: 3 })).toEqual({
      roomId: ROOM,
      keyVersion: 3,
    });
  });

  it.each([
    ['sem keyVersion', { roomId: ROOM }],
    ['keyVersion 0', { roomId: ROOM, keyVersion: 0 }],
    ['keyVersion fracionária', { roomId: ROOM, keyVersion: 1.5 }],
    ['keyVersion em texto', { roomId: ROOM, keyVersion: '1' }],
    ['sala que não é UUID', { roomId: 'abc', keyVersion: 1 }],
    ['campo a mais', { roomId: ROOM, keyVersion: 1, extra: true }],
  ])('recusa %s', (_nome, input) => {
    expect(callTokenInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('callTokenSchema (item 1)', () => {
  const ok = { url: 'wss://live.exemplo.com', token: 'jwt', expiresAt: '2026-12-12T20:00:00.000Z' };

  it('url do LiveKit em ws ou wss, o JWT e a validade', () => {
    expect(callTokenSchema.parse(ok)).toEqual(ok);
    expect(callTokenSchema.safeParse({ ...ok, url: 'ws://localhost:7880' }).success).toBe(true);
  });

  it.each([
    ['url http', { ...ok, url: 'http://live.exemplo.com' }],
    ['url que não é url', { ...ok, url: 'localhost' }],
    ['token vazio', { ...ok, token: '' }],
    ['validade que não é data', { ...ok, expiresAt: 'amanhã' }],
  ])('recusa %s', (_nome, value) => {
    expect(callTokenSchema.safeParse(value).success).toBe(false);
  });
});

describe('activeCallsSchema (item 22)', () => {
  it('lista de salas com quem está na chamada', () => {
    const value = { calls: [{ roomId: ROOM, participants: ['u1', 'u2'] }] };
    expect(activeCallsSchema.parse(value)).toEqual(value);
    expect(activeCallsSchema.parse({ calls: [] })).toEqual({ calls: [] });
  });

  it('a mesma pessoa não aparece duas vezes (item 20)', () => {
    expect(
      activeCallsSchema.safeParse({ calls: [{ roomId: ROOM, participants: ['u1', 'u1'] }] })
        .success,
    ).toBe(false);
  });

  it('participante vazio ou sala inválida são recusados', () => {
    expect(
      activeCallsSchema.safeParse({ calls: [{ roomId: ROOM, participants: [''] }] }).success,
    ).toBe(false);
    expect(
      activeCallsSchema.safeParse({ calls: [{ roomId: 'x', participants: [] }] }).success,
    ).toBe(false);
  });
});

describe('callEndReasonSchema (itens 24 e 26)', () => {
  it('chave trocada ou grupo excluído', () => {
    expect(callEndReasonSchema.parse('key_rotated')).toBe('key_rotated');
    expect(callEndReasonSchema.parse('room_deleted')).toBe('room_deleted');
    expect(callEndReasonSchema.safeParse('outro').success).toBe(false);
  });
});

describe('eventos de chamada no WebSocket (itens 12 a 14, 24 e 26)', () => {
  it('call.updated traz a sala e quem está nela (vazio = acabou)', () => {
    const event = { type: 'call.updated', roomId: ROOM, participants: ['u1'] };
    expect(serverWsEventSchema.parse(event)).toEqual(event);
    expect(
      serverWsEventSchema.safeParse({ type: 'call.updated', roomId: ROOM, participants: [] })
        .success,
    ).toBe(true);
  });

  it('call.updated não aceita a mesma pessoa duas vezes', () => {
    expect(
      serverWsEventSchema.safeParse({
        type: 'call.updated',
        roomId: ROOM,
        participants: ['u1', 'u1'],
      }).success,
    ).toBe(false);
  });

  it('call.ended exige o motivo', () => {
    const event = { type: 'call.ended', roomId: ROOM, reason: 'key_rotated' };
    expect(serverWsEventSchema.parse(event)).toEqual(event);
    expect(serverWsEventSchema.safeParse({ type: 'call.ended', roomId: ROOM }).success).toBe(false);
    expect(
      serverWsEventSchema.safeParse({ type: 'call.ended', roomId: ROOM, reason: 'x' }).success,
    ).toBe(false);
  });

  it('call.started saiu do contrato (quem está na chamada vem de call.updated)', () => {
    expect(
      serverWsEventSchema.safeParse({ type: 'call.started', roomId: ROOM, startedBy: 'u1' })
        .success,
    ).toBe(false);
  });
});

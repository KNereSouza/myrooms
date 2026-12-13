import { describe, expect, it } from 'vitest';
import {
  byTime,
  forgetRoom,
  keyId,
  memberChangeBlock,
  roomBody,
  sortRooms,
  upsert,
} from '../../src/chat/chat-helpers';
import { NO_KEYS, NOT_OPEN, TOO_FEW } from '../../src/chat/chat-text';
import type { ChatMessage } from '../../src/chat/chat-types';

const message = (id: string, createdAt: string, text = id): ChatMessage => ({
  id,
  roomId: 'r',
  senderId: 'u',
  text,
  unreadable: false,
  createdAt,
  keyVersion: 1,
  status: 'sent',
});

describe('ajudantes puros do chat', () => {
  it('keyId junta sala e versão', () => {
    expect(keyId('r1', 3)).toBe('r1:3');
  });

  it('byTime ordena por data e desempata por id', () => {
    const a = message('a', '2026-01-01T00:00:00Z');
    const b = message('b', '2026-01-01T00:00:00Z');
    const c = message('c', '2026-01-02T00:00:00Z');

    expect([c, b, a].sort(byTime).map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });

  it('upsert junta por id (a nova versão vence) e ordena', () => {
    const old = message('a', '2026-01-01T00:00:00Z', 'velha');
    const next = message('a', '2026-01-01T00:00:00Z', 'nova');
    const other = message('b', '2026-01-02T00:00:00Z');

    const merged = upsert([other, old], [next]);

    expect(merged.map((m) => [m.id, m.text])).toEqual([
      ['a', 'nova'],
      ['b', 'b'],
    ]);
  });

  it('sortRooms: a conversa mais recente primeiro (sem mensagem, vale a criação)', () => {
    const room = (id: string, createdAt: string, lastMessageAt: string | null) =>
      ({ id, createdAt, lastMessageAt }) as Parameters<typeof sortRooms>[0][number];

    const sorted = sortRooms([
      room('velha', '2026-01-01T00:00:00Z', null),
      room('ativa', '2025-01-01T00:00:00Z', '2026-03-01T00:00:00Z'),
      room('nova', '2026-02-01T00:00:00Z', null),
    ]);

    expect(sorted.map((r) => r.id)).toEqual(['ativa', 'nova', 'velha']);
  });

  it('roomBody: DM sem nome, grupo com nome (vazio se faltar)', () => {
    const members = [{ userId: 'u', encryptedRoomKey: 'k' }];

    expect(roomBody({ type: 'dm', members: [] }, members)).toEqual({ type: 'dm', members });
    expect(roomBody({ type: 'group', name: 'Time', members: [] }, members)).toEqual({
      type: 'group',
      name: 'Time',
      members,
    });
    expect(roomBody({ type: 'group', members: [] }, members)).toMatchObject({ name: '' });
  });

  it('memberChangeBlock: sala fechada, gente de menos, sem chave pública, ou livre', () => {
    expect(memberChangeBlock(false, 5, [])).toBe(NOT_OPEN);
    expect(memberChangeBlock(true, 1, [])).toBe(TOO_FEW);
    expect(memberChangeBlock(true, 3, null)).toBe(NO_KEYS);
    expect(memberChangeBlock(true, 3, [])).toBeNull();
  });

  it('forgetRoom tira do mapa só o que é da sala', () => {
    const map = new Map([
      ['1', { roomId: 'a' }],
      ['2', { roomId: 'b' }],
    ]);

    forgetRoom(map, 'a');

    expect([...map.keys()]).toEqual(['2']);
  });
});

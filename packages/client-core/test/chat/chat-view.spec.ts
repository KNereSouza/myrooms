import type { PublicUser, RoomDetail, RoomSummary } from '@myrooms/shared-types';
import { describe, expect, it } from 'vitest';
import type { ChatMessage, RoomView } from '../../src/chat/chat-types';
import {
  canManageMembers,
  chatSubtitle,
  memberCandidates,
  memberRows,
  messageRows,
  resolveMembers,
  roomRows,
  totalUnread,
  typingText,
} from '../../src/chat/chat-view';

const user = (id: string, name: string, publicKey: string | null = 'KEY'): PublicUser => ({
  id,
  name,
  image: null,
  publicKey,
});
const ME = user('me', 'Ana');
const BIA = user('bia', 'Bia');
const CAIO = user('caio', 'Caio');

const summary = (over: Partial<RoomSummary> = {}): RoomSummary => ({
  id: 'r1',
  name: null,
  type: 'dm',
  ownerId: 'me',
  keyVersion: 1,
  createdAt: '2026-12-06T10:00:00Z',
  members: [
    { id: 'me', name: 'Ana', image: null },
    { id: 'bia', name: 'Bia', image: null },
  ],
  unreadCount: 0,
  lastMessageAt: null,
  ...over,
});
const detail = (over: Partial<RoomDetail> = {}): RoomDetail => ({
  id: 'r1',
  name: null,
  type: 'dm',
  ownerId: 'me',
  keyVersion: 1,
  createdAt: '2026-12-06T10:00:00Z',
  members: [ME, BIA],
  keys: [],
  ...over,
});
const message = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'm1',
  roomId: 'r1',
  senderId: 'bia',
  text: 'oi',
  unreadable: false,
  createdAt: '2026-12-06T10:00:00Z',
  keyVersion: 1,
  status: 'sent',
  ...over,
});
const view = (over: Partial<RoomView> = {}): RoomView => ({
  load: 'ready',
  error: null,
  detail: detail(),
  messages: [],
  nextBefore: null,
  loadingOlder: false,
  typing: [],
  ...over,
});

describe('roomRows (linha 75)', () => {
  const presence = (id: string) => (id === 'bia' ? ('online' as const) : undefined);

  it('DM: nome e avatar da outra pessoa, presença dela, não lidas', () => {
    expect(roomRows([summary({ unreadCount: 3 })], 'me', presence)).toEqual([
      { id: 'r1', title: 'Bia', avatarSeed: 'bia', kind: 'dm', presence: 'online', unread: 3 },
    ]);
  });

  it('DM com quem não está na lista de amigos (ou ficou offline): offline', () => {
    const rows = roomRows([summary()], 'me', () => undefined);
    expect(rows[0]?.presence).toBe('offline');
  });

  it('grupo: nome da sala, avatar da sala, sem presença; sem nome vira "sem nome"', () => {
    const rows = roomRows(
      [
        summary({ id: 'g1', type: 'group', name: 'casa' }),
        summary({ id: 'g2', type: 'group', name: null }),
      ],
      'me',
      presence,
    );
    expect(rows).toEqual([
      { id: 'g1', title: 'casa', avatarSeed: 'g1', kind: 'group', unread: 0 },
      { id: 'g2', title: 'sem nome', avatarSeed: 'g2', kind: 'group', unread: 0 },
    ]);
  });
});

describe('totalUnread', () => {
  it('soma as não lidas de todas as salas', () => {
    expect(totalUnread([summary({ unreadCount: 3 }), summary({ id: 'r2', unreadCount: 4 })])).toBe(
      7,
    );
    expect(totalUnread([])).toBe(0);
  });
});

describe('chatSubtitle', () => {
  it('DM: a presença em texto; grupo: quantos membros', () => {
    expect(chatSubtitle(detail(), 'me', () => 'away')).toBe('[ausente]');
    expect(chatSubtitle(detail(), 'me', () => undefined)).toBe('[offline]');
    expect(
      chatSubtitle(
        detail({ type: 'group', name: 'casa', members: [ME, BIA, CAIO] }),
        'me',
        () => undefined,
      ),
    ).toBe('3 membros');
    expect(chatSubtitle(detail({ type: 'group', members: [ME] }), 'me', () => undefined)).toBe(
      '1 membro',
    );
  });
});

describe('messageRows (linha 76)', () => {
  it('nome de quem enviou, se é da própria pessoa e o estado', () => {
    const rows = messageRows(
      view({
        messages: [
          message({ id: 'a', senderId: 'bia' }),
          message({ id: 'b', senderId: 'me', status: 'failed', error: 'sem conexão.' }),
          message({ id: 'c', senderId: 'fantasma', unreadable: true, text: '[mensagem ilegível]' }),
        ],
      }),
      'me',
    );
    expect(rows).toMatchObject([
      { id: 'a', senderName: 'Bia', mine: false, status: 'sent' },
      { id: 'b', senderName: 'Ana', mine: true, status: 'failed', error: 'sem conexão.' },
      { id: 'c', senderName: 'alguém', mine: false, unreadable: true },
    ]);
  });

  it('sem os detalhes da sala ainda: lista vazia', () => {
    expect(messageRows(view({ detail: null }), 'me')).toEqual([]);
  });

  it('anexo (spec anexos 38 e 39): nome, tamanho legível e estado; mensagem comum não tem cartão', () => {
    const card = { name: 'planta.pdf', mime: 'application/pdf', size: 2411724, unreadable: false };
    const rows = messageRows(
      view({
        messages: [
          message({ id: 'a' }),
          message({ id: 'b', attachment: { ...card, transfer: 'idle' } }),
          message({
            id: 'c',
            attachment: { ...card, transfer: 'failed', error: 'arquivo corrompido.' },
          }),
          message({
            id: 'd',
            attachment: { name: '', mime: '', size: 0, unreadable: true, transfer: 'idle' },
          }),
        ],
      }),
      'me',
    );

    expect(rows[0]).not.toHaveProperty('attachment');
    expect(rows[1]?.attachment).toEqual({
      name: 'planta.pdf',
      sizeLabel: '2,3 MB',
      unreadable: false,
      transfer: 'idle',
    });
    expect(rows[2]?.attachment).toMatchObject({ transfer: 'failed', error: 'arquivo corrompido.' });
    expect(rows[3]?.attachment).toMatchObject({ unreadable: true, sizeLabel: '' });
  });
});

describe('typingText (linha 70)', () => {
  it('nomes de quem digita, nunca o da própria pessoa', () => {
    expect(typingText(view({ typing: ['bia'] }), 'me')).toBe('Bia está digitando...');
    expect(typingText(view({ typing: ['bia', 'me'] }), 'me')).toBe('Bia está digitando...');
    expect(typingText(view({ typing: [] }), 'me')).toBeNull();
  });
});

describe('membros (linha 79)', () => {
  const group = detail({ type: 'group', name: 'casa', members: [ME, BIA] });

  it('só quem criou o grupo gerencia; DM nunca', () => {
    expect(canManageMembers(group, 'me')).toBe(true);
    expect(canManageMembers(group, 'bia')).toBe(false);
    expect(canManageMembers(detail(), 'me')).toBe(false);
  });

  it('memberRows marca quem é admin', () => {
    expect(memberRows(group)).toEqual([
      { id: 'me', name: 'Ana', owner: true },
      { id: 'bia', name: 'Bia', owner: false },
    ]);
  });

  it('candidatos: amigos que ainda não estão na sala', () => {
    expect(memberCandidates([BIA, CAIO], group)).toEqual([{ id: 'caio', name: 'Caio' }]);
  });

  it('resolveMembers monta a lista completa (com chave pública) a partir dos ids', () => {
    const list = resolveMembers(['me', 'bia', 'caio'], group, [BIA, CAIO]);
    expect(list.map((u) => u.id)).toEqual(['me', 'bia', 'caio']);
    expect(list.every((u) => u.publicKey === 'KEY')).toBe(true);
  });

  it('id que não se resolve é descartado (nunca inventa uma pessoa)', () => {
    expect(resolveMembers(['me', 'fantasma'], group, [])).toEqual([ME]);
  });
});

describe('casos sem a outra pessoa ou sem detalhe', () => {
  it('DM cuja outra pessoa não está na lista: offline, avatar da sala', () => {
    const alone = summary({ members: [{ id: 'me', name: 'Ana', image: null }] });

    expect(roomRows([alone], 'me', () => 'online')[0]).toMatchObject({
      avatarSeed: 'r1',
      presence: 'offline',
    });
    expect(chatSubtitle(detail({ members: [ME] }), 'me', () => 'online')).toBe('[offline]');
  });

  it('digitando: nome desconhecido vira "alguém"; sem detalhe também', () => {
    expect(typingText(view({ typing: ['x'] }), 'me')).toBe('alguém está digitando...');
    expect(typingText(view({ detail: null, typing: ['bia'] }), 'me')).toBe(
      'alguém está digitando...',
    );
  });
});

describe('roomRows: kind', () => {
  it('DM e grupo saem com o tipo, para as abas da lista', () => {
    const rows = roomRows(
      [summary({ id: 'a' }), summary({ id: 'b', type: 'group', name: 'casa' })],
      'me',
      () => undefined,
    );

    expect(rows.map((r) => r.kind)).toEqual(['dm', 'group']);
  });
});

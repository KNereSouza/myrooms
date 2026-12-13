import {
  deriveCallKey,
  exportPublicKey,
  generateAesKey,
  generateIdentityKeyPair,
  importPublicKey,
  sealRoomKey,
} from '@myrooms/crypto-core';
import type { RoomDetail, RoomSummary } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import type { RoomsApi } from '../../src/api/rooms-api';
import { createChatStore } from '../../src/chat/chat-store';

/** Spec `chamadas.md`, itens 34 e 36: o `chat-store` entrega a chave da chamada da versão atual. */
const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const at = new Date(Date.UTC(2026, 11, 12, 10, 0, 0)).toISOString();
const ok = <T>(data: T) => Promise.resolve({ ok: true as const, data });
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

async function setup() {
  const pair = await generateIdentityKeyPair();
  const publicKey = await exportPublicKey(pair.publicKey);
  const me = { id: 'me', name: 'Ana', image: null, publicKey };
  const detail = async (version: number, key: CryptoKey): Promise<RoomDetail> => ({
    id: ROOM,
    name: 'casa',
    type: 'group',
    ownerId: 'me',
    keyVersion: version,
    createdAt: at,
    members: [me],
    keys: [
      {
        keyVersion: version,
        encryptedRoomKey: await sealRoomKey(key, await importPublicKey(publicKey)),
      },
    ],
  });
  const summary: RoomSummary = {
    id: ROOM,
    name: 'casa',
    type: 'group',
    ownerId: 'me',
    keyVersion: 1,
    createdAt: at,
    members: [{ id: 'me', name: 'Ana', image: null }],
    unreadCount: 0,
    lastMessageAt: null,
  };
  const api = {
    list: vi.fn<RoomsApi['list']>(() => ok([summary])),
    open: vi.fn<RoomsApi['open']>(),
    create: vi.fn<RoomsApi['create']>(),
    changeMembers: vi.fn<RoomsApi['changeMembers']>(() => ok(null)),
    remove: vi.fn<RoomsApi['remove']>(() => ok(null)),
    markRead: vi.fn<RoomsApi['markRead']>(() => ok(null)),
    history: vi.fn<RoomsApi['history']>(() => ok({ messages: [], nextBefore: null })),
  };
  const store = createChatStore({
    api,
    send: () => true,
    self: () => ({ id: 'me', publicKey, privateKey: pair.privateKey }),
  });
  const key1 = await generateAesKey();
  api.open.mockResolvedValue({ ok: true, data: await detail(1, key1) });
  await store.getState().loadRooms();
  return { api, store, detail, key1, state: () => store.getState() };
}

describe('callKey', () => {
  it('sala aberta e legível: a chave da chamada da versão atual, igual à derivada da RoomKey', async () => {
    const t = await setup();
    await t.state().openRoom(ROOM);

    const out = await t.state().callKey(ROOM);

    expect(out?.keyVersion).toBe(1);
    expect(hex(out?.key ?? new Uint8Array())).toBe(
      hex(await deriveCallKey(t.key1, { roomId: ROOM, keyVersion: 1 })),
    );
  });

  it('sala que não foi aberta: null', async () => {
    const t = await setup();

    expect(await t.state().callKey(ROOM)).toBeNull();
  });

  it('sala aberta mas sem a chave desta versão (ilegível): null', async () => {
    const t = await setup();
    t.api.open.mockResolvedValue({
      ok: true,
      data: { ...(await t.detail(1, t.key1)), keys: [] },
    });
    await t.state().openRoom(ROOM);

    expect(await t.state().callKey(ROOM)).toBeNull();
  });

  it('depois de lock: null (a chave não fica no aparelho)', async () => {
    const t = await setup();
    await t.state().openRoom(ROOM);

    t.state().lock();

    expect(await t.state().callKey(ROOM)).toBeNull();
  });
});

describe('refreshRoom', () => {
  it('traz a versão nova da chave e a chave da chamada muda', async () => {
    const t = await setup();
    await t.state().openRoom(ROOM);
    const before = await t.state().callKey(ROOM);
    const key2 = await generateAesKey();
    t.api.open.mockResolvedValue({ ok: true, data: await t.detail(2, key2) });

    const ready = await t.state().refreshRoom(ROOM);
    const after = await t.state().callKey(ROOM);

    expect(ready).toBe(true);
    expect(after?.keyVersion).toBe(2);
    expect(hex(after?.key ?? new Uint8Array())).not.toBe(hex(before?.key ?? new Uint8Array()));
  });

  it('a rede falhou: false e a versão antiga continua', async () => {
    const t = await setup();
    await t.state().openRoom(ROOM);
    t.api.open.mockResolvedValue({ ok: false, status: null });

    const ready = await t.state().refreshRoom(ROOM);

    expect(ready).toBe(false);
    expect((await t.state().callKey(ROOM))?.keyVersion).toBe(1);
  });
});

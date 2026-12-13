import {
  decryptMessage,
  encryptMessage,
  exportPublicKey,
  generateAesKey,
  generateIdentityKeyPair,
  openRoomKey,
  sealRoomKey,
} from '@myrooms/crypto-core';
import type {
  ClientWsEvent,
  EncryptedMessage,
  RoomDetail,
  RoomSummary,
  ServerWsEvent,
} from '@myrooms/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomsApi } from '../../src/api/rooms-api';
import { createChatStore } from '../../src/chat/chat-store';
import type { ChatDeps } from '../../src/chat/chat-types';

/** Spec `salas-chat.md`, linhas 61 a 73. Criptografia real (WebCrypto); só a rede é simulada. */
interface Person {
  id: string;
  name: string;
  publicKey: string;
  privateKey: CryptoKey;
}
async function person(id: string, name: string): Promise<Person> {
  const pair = await generateIdentityKeyPair();
  return {
    id,
    name,
    publicKey: await exportPublicKey(pair.publicKey),
    privateKey: pair.privateKey,
  };
}

const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const OTHER_ROOM = '9b2c1d3e-1111-4222-8333-444455556666';
const at = (n: number) => new Date(Date.UTC(2026, 11, 6, 10, 0, n)).toISOString();
let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;

let me: Person;
let bia: Person;
let caio: Person;
beforeEach(async () => {
  counter = 0;
  [me, bia, caio] = await Promise.all([
    person('me', 'Ana'),
    person('bia', 'Bia'),
    person('caio', 'Caio'),
  ]);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(() => vi.useRealTimers());

const toPublic = (p: Person) => ({ id: p.id, name: p.name, image: null, publicKey: p.publicKey });

/** A sala como o servidor a entrega a `viewer`: um envelope por versão que ele pode abrir. */
async function detail(
  viewer: Person,
  keys: Array<{ version: number; key: CryptoKey }>,
  over: Partial<RoomDetail> = {},
): Promise<RoomDetail> {
  const version = Math.max(...keys.map((k) => k.version));
  return {
    id: ROOM,
    name: null,
    type: 'dm',
    ownerId: 'me',
    keyVersion: version,
    createdAt: at(0),
    members: [toPublic(me), toPublic(bia)],
    keys: await Promise.all(
      keys.map(async (k) => ({
        keyVersion: k.version,
        encryptedRoomKey: await sealRoomKey(k.key, await importKey(viewer.publicKey)),
      })),
    ),
    ...over,
  };
}
async function importKey(publicKey: string) {
  const { importPublicKey } = await import('@myrooms/crypto-core');
  return importPublicKey(publicKey);
}

async function cipher(
  sender: Person,
  key: CryptoKey,
  text: string,
  over: { id?: string; keyVersion?: number; createdAt?: string; roomId?: string } = {},
): Promise<EncryptedMessage> {
  const roomId = over.roomId ?? ROOM;
  const keyVersion = over.keyVersion ?? 1;
  const payload = await encryptMessage(key, { roomId, keyVersion, senderId: sender.id }, text);
  return {
    id: over.id ?? uuid(),
    roomId,
    senderId: sender.id,
    keyVersion,
    ciphertext: payload.ciphertext,
    iv: payload.iv,
    attachmentKey: null,
    attachmentMetaEncrypted: null,
    createdAt: over.createdAt ?? at(1),
  };
}

const summary = (over: Partial<RoomSummary> = {}): RoomSummary => ({
  id: ROOM,
  name: null,
  type: 'dm',
  ownerId: 'me',
  keyVersion: 1,
  createdAt: at(0),
  members: [
    { id: 'me', name: 'Ana', image: null },
    { id: 'bia', name: 'Bia', image: null },
  ],
  unreadCount: 0,
  lastMessageAt: null,
  ...over,
});

const ok = <T>(data: T) => Promise.resolve({ ok: true as const, data });

function fakeApi() {
  return {
    list: vi.fn<RoomsApi['list']>(() => ok([])),
    open: vi.fn<RoomsApi['open']>(),
    create: vi.fn<RoomsApi['create']>(),
    changeMembers: vi.fn<RoomsApi['changeMembers']>(() => ok(null)),
    remove: vi.fn<RoomsApi['remove']>(() => ok(null)),
    markRead: vi.fn<RoomsApi['markRead']>(() => ok(null)),
    history: vi.fn<RoomsApi['history']>(() => ok({ messages: [], nextBefore: null })),
  };
}

function setup(over: { self?: ChatDeps['self']; send?: ChatDeps['send'] } = {}) {
  const api = fakeApi();
  const sent: ClientWsEvent[] = [];
  const net = { up: true };
  const store = createChatStore({
    api,
    send:
      over.send ??
      ((event) => {
        if (!net.up) {
          return false;
        }
        sent.push(event);
        return true;
      }),
    self: over.self ?? (() => ({ id: me.id, publicKey: me.publicKey, privateKey: me.privateKey })),
    uuid,
  });
  const state = () => store.getState();
  const view = (id = ROOM) => state().views[id];
  const texts = (id = ROOM) => view(id)?.messages.map((m) => m.text);
  return { api, sent, net, store, state, view, texts };
}

/** Abre a sala com a RoomKey v1 e devolve a chave (para cifrar mensagens de teste). */
async function openedRoom(
  history: EncryptedMessage[] = [],
  nextBefore: string | null = null,
  deps: { send?: ChatDeps['send'] } = {},
) {
  const t = setup(deps);
  const key = await generateAesKey();
  t.api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 1, key }]) });
  t.api.list.mockResolvedValue({ ok: true, data: [summary()] });
  t.api.history.mockResolvedValue({ ok: true, data: { messages: history, nextBefore } });
  await t.state().loadRooms();
  await t.state().openRoom(ROOM);
  return { ...t, key };
}

describe('61. createRoom', () => {
  it('DM: gera a RoomKey, sela para as duas pessoas (a mesma chave) e devolve a sala', async () => {
    const t = setup();
    t.api.create.mockResolvedValue({
      ok: true,
      data: await detail(me, [{ version: 1, key: await generateAesKey() }]),
    });

    const result = await t.state().createRoom({ type: 'dm', members: [toPublic(bia)] });

    expect(result).toEqual({ roomId: ROOM });
    const input = t.api.create.mock.calls[0]?.[0];
    expect(input?.type).toBe('dm');
    expect(input).not.toHaveProperty('name');
    expect(input?.members.map((m) => m.userId).sort()).toEqual(['bia', 'me']);
    const [mine, hers] = await Promise.all([
      openRoomKey(
        input?.members.find((m) => m.userId === 'me')?.encryptedRoomKey ?? '',
        me.privateKey,
      ),
      openRoomKey(
        input?.members.find((m) => m.userId === 'bia')?.encryptedRoomKey ?? '',
        bia.privateKey,
      ),
    ]);
    const ctx = { roomId: ROOM, keyVersion: 1, senderId: 'me' };
    expect(await decryptMessage(hers, ctx, await encryptMessage(mine, ctx, 'mesma chave'))).toBe(
      'mesma chave',
    );
    expect(t.api.list).toHaveBeenCalled();
  });

  it('grupo: manda o nome e uma chave para cada membro', async () => {
    const t = setup();
    t.api.create.mockResolvedValue({
      ok: true,
      data: await detail(me, [{ version: 1, key: await generateAesKey() }], {
        type: 'group',
        name: 'casa',
      }),
    });

    await t
      .state()
      .createRoom({ type: 'group', name: 'casa', members: [toPublic(bia), toPublic(caio)] });

    expect(t.api.create.mock.calls[0]?.[0]).toMatchObject({ type: 'group', name: 'casa' });
    expect(t.api.create.mock.calls[0]?.[0].members).toHaveLength(3);
  });

  it('alguém sem chave pública (ainda sem cofre): erro na voz da marca, sem chamar a API', async () => {
    const t = setup();

    const result = await t
      .state()
      .createRoom({ type: 'dm', members: [{ ...toPublic(bia), publicKey: null }] });

    expect(result).toEqual({ error: expect.stringMatching(/frase-senha/) });
    expect(t.api.create).not.toHaveBeenCalled();
  });

  it('erro da API vira mensagem (NOT_FRIENDS)', async () => {
    const t = setup();
    t.api.create.mockResolvedValue({ ok: false, status: 403, code: 'NOT_FRIENDS' });

    const result = await t.state().createRoom({ type: 'dm', members: [toPublic(bia)] });

    expect(result).toEqual({ error: expect.stringMatching(/amigos/) });
  });

  it('com o cofre bloqueado (sem chave privada): erro, sem chamar a API', async () => {
    const t = setup({ self: () => null });

    const result = await t.state().createRoom({ type: 'dm', members: [toPublic(bia)] });

    expect('error' in result).toBe(true);
    expect(t.api.create).not.toHaveBeenCalled();
  });
});

describe('62 e 63. openRoom', () => {
  it('62. abre os envelopes, mostra o histórico decifrado em ordem e marca como lida', async () => {
    const key = await generateAesKey();
    const t = setup();
    t.api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 1, key }]) });
    t.api.list.mockResolvedValue({ ok: true, data: [summary({ unreadCount: 2 })] });
    // O servidor entrega da mais nova para a mais antiga.
    t.api.history.mockResolvedValue({
      ok: true,
      data: {
        messages: [
          await cipher(bia, key, 'segunda', { createdAt: at(2) }),
          await cipher(bia, key, 'primeira', { createdAt: at(1) }),
        ],
        nextBefore: null,
      },
    });
    await t.state().loadRooms();

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('ready');
    expect(t.texts()).toEqual(['primeira', 'segunda']);
    expect(t.state().activeRoomId).toBe(ROOM);
    expect(t.api.markRead).toHaveBeenCalledWith(ROOM);
    expect(t.state().rooms[0]?.unreadCount).toBe(0);
  });

  it('63. envelope adulterado (de outra pessoa): a sala fica "unreadable"; as demais seguem', async () => {
    const t = setup();
    const key = await generateAesKey();
    const forBia = await detail(bia, [{ version: 1, key }]);
    t.api.open.mockImplementation((id) =>
      id === ROOM
        ? ok({ ...forBia, keys: forBia.keys })
        : detail(me, [{ version: 1, key }], { id: OTHER_ROOM }).then((d) => ({
            ok: true as const,
            data: d,
          })),
    );

    await t.state().openRoom(ROOM);
    await t.state().openRoom(OTHER_ROOM);

    expect(t.view(ROOM)?.load).toBe('unreadable');
    expect(t.view(OTHER_ROOM)?.load).toBe('ready');
  });

  it('falha de rede ao abrir: a sala fica em "error" com a mensagem', async () => {
    const t = setup();
    t.api.open.mockResolvedValue({ ok: false, status: null });

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('error');
  });

  it('sala que o servidor diz não existir (404): "error"', async () => {
    const t = setup();
    t.api.open.mockResolvedValue({ ok: false, status: 404, code: 'NOT_FOUND' });

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('error');
    expect(t.view()?.error).toMatch(/não existe/);
  });

  it('closeRoom: a sala deixa de ser a ativa', async () => {
    const t = await openedRoom();

    t.state().closeRoom();

    expect(t.state().activeRoomId).toBeNull();
  });
});

describe('64 a 66. enviar', () => {
  it('64. aparece na hora como "sending", sai cifrada pelo WS e vira "sent" quando o message.new chega', async () => {
    const t = await openedRoom();

    const pending = t.state().send(ROOM, 'olá');
    expect(t.view()?.messages).toMatchObject([{ text: 'olá', status: 'sending', senderId: 'me' }]);
    await pending;

    const event = t.sent[0];
    expect(event).toMatchObject({ type: 'message.send', roomId: ROOM, keyVersion: 1 });
    expect(JSON.stringify(event)).not.toContain('olá');
    const message = t.view()?.messages[0];
    expect(message?.id).toBe((event as { id: string }).id);

    const sentEvent = event as Extract<ClientWsEvent, { type: 'message.send' }>;
    await t.state().handleEvent({
      type: 'message.new',
      message: {
        ...sentEvent,
        senderId: 'me',
        attachmentKey: null,
        attachmentMetaEncrypted: null,
        createdAt: at(9),
      },
    });

    expect(t.view()?.messages).toMatchObject([
      { id: sentEvent.id, text: 'olá', status: 'sent', createdAt: at(9) },
    ]);
  });

  it('texto em branco não é enviado', async () => {
    const t = await openedRoom();

    expect(await t.state().send(ROOM, '   ')).toBeNull();

    expect(t.sent).toEqual([]);
    expect(t.view()?.messages).toEqual([]);
  });

  it('acima de 4.000 caracteres: erro, nada sai nem aparece', async () => {
    const t = await openedRoom();

    const error = await t.state().send(ROOM, 'a'.repeat(4001));

    expect(error).toMatch(/4\.?000/);
    expect(t.sent).toEqual([]);
    expect(t.view()?.messages).toEqual([]);
  });

  it('sala que não abriu (sem chave): não envia', async () => {
    const t = setup();

    expect(await t.state().send(ROOM, 'oi')).toMatch(/sala/);
    expect(t.sent).toEqual([]);
  });

  it('65. STALE_KEY_VERSION: busca as chaves de novo e reenvia UMA vez, com o mesmo id', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');
    const first = t.sent[0] as Extract<ClientWsEvent, { type: 'message.send' }>;
    const key2 = await generateAesKey();
    t.api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 2, key: key2 }]) });

    await t.state().handleEvent({
      type: 'error',
      code: 'STALE_KEY_VERSION',
      message: 'x',
      currentKeyVersion: 2,
    });

    const second = t.sent[1] as Extract<ClientWsEvent, { type: 'message.send' }>;
    expect(second).toMatchObject({ id: first.id, keyVersion: 2 });
    expect(t.view()?.messages[0]?.status).toBe('sending');

    await t.state().handleEvent({
      type: 'error',
      code: 'STALE_KEY_VERSION',
      message: 'x',
      currentKeyVersion: 3,
    });

    expect(t.sent).toHaveLength(2);
    expect(t.view()?.messages[0]).toMatchObject({ status: 'failed', text: 'oi' });
  });

  it('outros erros do envio viram "failed" com a mensagem (NOT_FRIENDS)', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');

    await t.state().handleEvent({ type: 'error', code: 'NOT_FRIENDS', message: 'x' });

    expect(t.view()?.messages[0]).toMatchObject({
      status: 'failed',
      error: expect.stringMatching(/amigos/),
    });
  });

  it('o erro vale para a mensagem mais antiga ainda sem resposta', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'um');
    await t.state().send(ROOM, 'dois');
    const [one] = t.sent as Extract<ClientWsEvent, { type: 'message.send' }>[];
    await t.state().handleEvent({
      type: 'message.new',
      message: {
        ...(one as object),
        senderId: 'me',
        attachmentKey: null,
        attachmentMetaEncrypted: null,
        createdAt: at(5),
      } as EncryptedMessage,
    });

    await t.state().handleEvent({ type: 'error', code: 'RATE_LIMITED', message: 'x' });

    expect(t.view()?.messages.map((m) => m.status)).toEqual(['sent', 'failed']);
  });

  it('um erro sem envio pendente é ignorado', async () => {
    const t = await openedRoom();

    await t.state().handleEvent({ type: 'error', code: 'INVALID_EVENT', message: 'x' });

    expect(t.view()?.messages).toEqual([]);
  });

  it('66. sem conexão: "failed" na hora; "tentar de novo" reenvia com o mesmo id', async () => {
    const t = await openedRoom();
    t.net.up = false;

    await t.state().send(ROOM, 'oi');

    const failed = t.view()?.messages[0];
    expect(failed).toMatchObject({ status: 'failed', text: 'oi' });
    expect(t.sent).toEqual([]);

    t.net.up = true;
    const pending = t.state().retry(ROOM, failed?.id ?? '');
    expect(t.view()?.messages[0]?.status).toBe('sending');
    await pending;

    expect(t.sent[0]).toMatchObject({ id: failed?.id, roomId: ROOM });
  });

  it('envio assíncrono (IPC do desktop): o ack que chega antes da resposta do envio não embaralha a fila', async () => {
    const releases: Array<(ok: boolean) => void> = [];
    const wire: ClientWsEvent[] = [];
    const t = await openedRoom([], null, {
      send: (event) => {
        wire.push(event);
        return new Promise<boolean>((resolve) => releases.push(resolve));
      },
    });

    const first = t.state().send(ROOM, 'um');
    await vi.waitFor(() => expect(wire).toHaveLength(1));
    const one = wire[0] as Extract<ClientWsEvent, { type: 'message.send' }>;
    // O ack (message.new) chega ANTES de o envio devolver a resposta.
    await t.state().handleEvent({
      type: 'message.new',
      message: {
        ...one,
        senderId: 'me',
        attachmentKey: null,
        attachmentMetaEncrypted: null,
        createdAt: at(5),
      },
    });
    releases[0]?.(true);
    await first;

    const second = t.state().send(ROOM, 'dois');
    await vi.waitFor(() => expect(wire).toHaveLength(2));
    releases[1]?.(true);
    await second;
    await t.state().handleEvent({ type: 'error', code: 'RATE_LIMITED', message: 'x' });

    expect(t.view()?.messages.map((m) => m.status)).toEqual(['sent', 'failed']);
  });

  it('envio assíncrono que devolve false: "failed" como no envio síncrono', async () => {
    const t = await openedRoom([], null, { send: () => Promise.resolve(false) });

    await t.state().send(ROOM, 'oi');

    expect(t.view()?.messages[0]).toMatchObject({
      status: 'failed',
      error: expect.stringMatching(/sem conexão/),
    });
  });

  it('a conexão cair com envio pendente o marca "failed"; o message.new depois o corrige (linha 41)', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');
    const sentEvent = t.sent[0] as Extract<ClientWsEvent, { type: 'message.send' }>;

    t.state().setConnected(false);
    expect(t.view()?.messages[0]?.status).toBe('failed');

    await t.state().handleEvent({
      type: 'message.new',
      message: {
        ...sentEvent,
        senderId: 'me',
        attachmentKey: null,
        attachmentMetaEncrypted: null,
        createdAt: at(4),
      },
    });

    expect(t.view()?.messages).toMatchObject([{ id: sentEvent.id, status: 'sent' }]);
  });
});

describe('67 e 68. receber', () => {
  it('67. mensagem de outra pessoa na sala aberta: decifra, acrescenta em ordem e marca como lida', async () => {
    const t = await openedRoom();
    t.api.markRead.mockClear();

    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(bia, t.key, 'oi, Ana', { createdAt: at(3) }),
    });

    expect(t.texts()).toEqual(['oi, Ana']);
    expect(t.view()?.messages[0]).toMatchObject({
      senderId: 'bia',
      status: 'sent',
      unreadable: false,
    });
    expect(t.api.markRead).toHaveBeenCalledWith(ROOM);
  });

  it('67. repetida (mesmo id) não duplica', async () => {
    const t = await openedRoom();
    const message = await cipher(bia, t.key, 'uma vez');

    await t.state().handleEvent({ type: 'message.new', message });
    await t.state().handleEvent({ type: 'message.new', message });

    expect(t.texts()).toEqual(['uma vez']);
  });

  it('67. sala que não está aberta: só conta como não lida e sobe na lista', async () => {
    const t = await openedRoom();
    t.state().closeRoom();
    t.api.markRead.mockClear();

    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(bia, t.key, 'oi', { createdAt: at(7) }),
    });

    expect(t.state().rooms[0]).toMatchObject({ unreadCount: 1, lastMessageAt: at(7) });
    expect(t.texts()).toEqual([]);
    expect(t.api.markRead).not.toHaveBeenCalled();
  });

  it('a minha mensagem vinda de outro aparelho não conta como não lida', async () => {
    const t = await openedRoom();
    t.state().closeRoom();

    await t
      .state()
      .handleEvent({ type: 'message.new', message: await cipher(me, t.key, 'do celular') });

    expect(t.state().rooms[0]?.unreadCount).toBe(0);
  });

  it('o contador de não lidas para em 99', async () => {
    const t = await openedRoom();
    t.state().closeRoom();
    t.api.list.mockResolvedValue({ ok: true, data: [summary({ unreadCount: 99 })] });
    await t.state().loadRooms();

    await t
      .state()
      .handleEvent({ type: 'message.new', message: await cipher(bia, t.key, 'mais uma') });

    expect(t.state().rooms[0]?.unreadCount).toBe(99);
  });

  it('mensagem de sala que a lista não conhece: recarrega a lista', async () => {
    const t = setup();
    t.api.list.mockResolvedValue({ ok: true, data: [summary()] });

    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(bia, await generateAesKey(), 'oi'),
    });

    expect(t.api.list).toHaveBeenCalled();
    expect(t.state().rooms).toHaveLength(1);
  });

  it('68. versão de chave que não temos, ou bytes que não decifram: "ilegível", sem quebrar a lista', async () => {
    const t = await openedRoom();
    const strange = await cipher(bia, await generateAesKey(), 'x', {
      keyVersion: 7,
      createdAt: at(2),
    });
    const broken = {
      ...(await cipher(bia, t.key, 'y', { createdAt: at(3) })),
      ciphertext: 'AAAAAAAAAAAAAAAAAAAAAAAA',
    };
    const fine = await cipher(bia, t.key, 'normal', { createdAt: at(4) });

    for (const message of [strange, broken, fine]) {
      await t.state().handleEvent({ type: 'message.new', message });
    }

    expect(t.view()?.messages.map((m) => [m.unreadable, m.text])).toEqual([
      [true, '[mensagem ilegível]'],
      [true, '[mensagem ilegível]'],
      [false, 'normal'],
    ]);
  });

  it('o aviso de "digitando" de quem acabou de enviar some', async () => {
    const t = await openedRoom();
    await t.state().handleEvent({ type: 'typing', roomId: ROOM, userId: 'bia' });
    expect(t.view()?.typing).toEqual(['bia']);

    await t.state().handleEvent({ type: 'message.new', message: await cipher(bia, t.key, 'oi') });

    expect(t.view()?.typing).toEqual([]);
  });
});

describe('69. histórico', () => {
  const page = async (key: CryptoKey, from: number, to: number) =>
    Promise.all(
      Array.from({ length: to - from + 1 }, (_, i) => to - i).map((n) =>
        cipher(bia, key, `m${n}`, {
          createdAt: at(n),
          id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
        }),
      ),
    );

  it('rolar para cima busca a página anterior (before), junta em ordem e sem duplicar', async () => {
    const key = await generateAesKey();
    const t = await openedRoom(await page(key, 3, 4), 'cursor-1');
    // openedRoom usa outra chave: reabre com a mesma deste teste.
    t.api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 1, key }]) });
    t.api.history.mockResolvedValue({
      ok: true,
      data: { messages: await page(key, 3, 4), nextBefore: '00000000-0000-4000-8000-000000000103' },
    });
    await t.state().openRoom(ROOM);
    t.api.history.mockResolvedValue({
      ok: true,
      data: { messages: await page(key, 2, 3), nextBefore: null },
    });

    await t.state().loadOlder(ROOM);

    expect(t.api.history).toHaveBeenLastCalledWith(ROOM, {
      before: '00000000-0000-4000-8000-000000000103',
      limit: 50,
    });
    expect(t.texts()).toEqual(['m2', 'm3', 'm4']);
    expect(t.view()?.nextBefore).toBeNull();
  });

  it('na última página não busca mais; duas rolagens seguidas dividem uma ida', async () => {
    const key = await generateAesKey();
    const t = setup();
    t.api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 1, key }]) });
    t.api.history.mockResolvedValue({
      ok: true,
      data: { messages: await page(key, 3, 4), nextBefore: 'cursor' },
    });
    await t.state().openRoom(ROOM);
    t.api.history.mockClear();
    let release: () => void = () => undefined;
    t.api.history.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ ok: true, data: { messages: [], nextBefore: null } });
        }),
    );

    const a = t.state().loadOlder(ROOM);
    const b = t.state().loadOlder(ROOM);
    expect(t.view()?.loadingOlder).toBe(true);
    release();
    await Promise.all([a, b]);
    await t.state().loadOlder(ROOM);

    expect(t.api.history).toHaveBeenCalledTimes(1);
    expect(t.view()?.loadingOlder).toBe(false);
  });

  it('falha ao buscar mais: a lista continua e a mensagem de erro fica na sala', async () => {
    const key = await generateAesKey();
    const t = setup();
    t.api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 1, key }]) });
    t.api.history.mockResolvedValue({
      ok: true,
      data: { messages: await page(key, 3, 4), nextBefore: 'cursor' },
    });
    await t.state().openRoom(ROOM);
    t.api.history.mockResolvedValue({ ok: false, status: null });

    await t.state().loadOlder(ROOM);

    expect(t.texts()).toEqual(['m3', 'm4']);
    expect(t.view()?.loadingOlder).toBe(false);
    expect(t.view()?.nextBefore).toBe('cursor');
  });
});

describe('70. digitando', () => {
  it('mostra quem digita e some após 4 s sem novo evento; um novo evento renova o prazo', async () => {
    const t = await openedRoom();

    await t.state().handleEvent({ type: 'typing', roomId: ROOM, userId: 'bia' });
    vi.advanceTimersByTime(3000);
    await t.state().handleEvent({ type: 'typing', roomId: ROOM, userId: 'bia' });
    vi.advanceTimersByTime(3000);
    expect(t.view()?.typing).toEqual(['bia']);

    vi.advanceTimersByTime(1001);

    expect(t.view()?.typing).toEqual([]);
  });

  it('o próprio aviso e o de sala sem tela aberta são ignorados', async () => {
    const t = await openedRoom();

    await t.state().handleEvent({ type: 'typing', roomId: ROOM, userId: 'me' });
    await t.state().handleEvent({ type: 'typing', roomId: OTHER_ROOM, userId: 'bia' });

    expect(t.view()?.typing).toEqual([]);
    expect(t.view(OTHER_ROOM)).toBeUndefined();
  });

  it('o envio do próprio typing é limitado a 1 por 2 s', async () => {
    const t = await openedRoom();

    t.state().typing(ROOM);
    t.state().typing(ROOM);
    vi.advanceTimersByTime(1500);
    t.state().typing(ROOM);
    expect(t.sent.filter((e) => e.type === 'typing')).toHaveLength(1);

    vi.advanceTimersByTime(600);
    t.state().typing(ROOM);

    expect(t.sent.filter((e) => e.type === 'typing')).toHaveLength(2);
  });
});

describe('71. changeMembers', () => {
  it('gera a RoomKey nova, sela para todos, envia com a versão + 1 e recarrega a sala', async () => {
    const t = await openedRoom();
    t.api.open.mockClear();

    const error = await t
      .state()
      .changeMembers(ROOM, [toPublic(me), toPublic(bia), toPublic(caio)]);

    expect(error).toBeNull();
    const input = t.api.changeMembers.mock.calls[0]?.[1];
    expect(t.api.changeMembers.mock.calls[0]?.[0]).toBe(ROOM);
    expect(input?.keyVersion).toBe(2);
    expect(input?.members.map((m) => m.userId).sort()).toEqual(['bia', 'caio', 'me']);
    const keys = await Promise.all(
      [me, bia, caio].map((p) =>
        openRoomKey(
          input?.members.find((m) => m.userId === p.id)?.encryptedRoomKey ?? '',
          p.privateKey,
        ),
      ),
    );
    const ctx = { roomId: ROOM, keyVersion: 2, senderId: 'me' };
    const secret = await encryptMessage(keys[0] as CryptoKey, ctx, 'todos leem');
    expect(await decryptMessage(keys[2] as CryptoKey, ctx, secret)).toBe('todos leem');
    expect(t.api.open).toHaveBeenCalled();
  });

  it('KEY_VERSION_CONFLICT: busca tudo de novo e avisa para tentar outra vez', async () => {
    const t = await openedRoom();
    t.api.changeMembers.mockResolvedValue({ ok: false, status: 409, code: 'KEY_VERSION_CONFLICT' });
    t.api.open.mockClear();
    t.api.list.mockClear();

    const error = await t
      .state()
      .changeMembers(ROOM, [toPublic(me), toPublic(bia), toPublic(caio)]);

    expect(error).toMatch(/mudou/);
    expect(t.api.open).toHaveBeenCalled();
    expect(t.api.list).toHaveBeenCalled();
  });

  it('outros erros viram mensagem (NOT_FRIENDS); alguém sem chave pública barra antes da rede', async () => {
    const t = await openedRoom();
    t.api.changeMembers.mockResolvedValue({ ok: false, status: 403, code: 'NOT_FRIENDS' });

    expect(
      await t.state().changeMembers(ROOM, [toPublic(me), toPublic(bia), toPublic(caio)]),
    ).toMatch(/amigos/);

    t.api.changeMembers.mockClear();
    expect(
      await t.state().changeMembers(ROOM, [toPublic(me), { ...toPublic(caio), publicKey: null }]),
    ).toMatch(/frase-senha/);
    expect(t.api.changeMembers).not.toHaveBeenCalled();
  });

  it('sala que não está aberta: erro, sem rede', async () => {
    const t = setup();

    expect(await t.state().changeMembers(ROOM, [toPublic(me), toPublic(bia)])).toMatch(/sala/);
    expect(t.api.changeMembers).not.toHaveBeenCalled();
  });
});

describe('72. eventos de sala', () => {
  it('room.created: recarrega a lista', async () => {
    const t = setup();
    t.api.list.mockResolvedValue({ ok: true, data: [summary()] });

    await t.state().handleEvent({
      type: 'room.created',
      room: { id: ROOM, name: null, type: 'dm', ownerId: 'bia', keyVersion: 1, createdAt: at(0) },
    });

    expect(t.state().rooms.map((r) => r.id)).toEqual([ROOM]);
  });

  it('room.updated: recarrega a sala aberta (membros e chaves) e a lista', async () => {
    const t = await openedRoom();
    const key2 = await generateAesKey();
    t.api.open.mockResolvedValue({
      ok: true,
      data: await detail(me, [{ version: 2, key: key2 }], {
        members: [toPublic(me), toPublic(bia), toPublic(caio)],
      }),
    });
    t.api.list.mockClear();

    await t.state().handleEvent({ type: 'room.updated', roomId: ROOM });

    expect(t.view()?.detail?.keyVersion).toBe(2);
    expect(t.view()?.detail?.members).toHaveLength(3);
    expect(t.api.list).toHaveBeenCalled();
  });

  it('room.removed: tira da lista, apaga a tela e fecha se estava aberta', async () => {
    const t = await openedRoom();

    await t.state().handleEvent({ type: 'room.removed', roomId: ROOM });

    expect(t.state().rooms).toEqual([]);
    expect(t.view()).toBeUndefined();
    expect(t.state().activeRoomId).toBeNull();
  });

  it('eventos de outros assuntos (presença) são ignorados', async () => {
    const t = setup();

    await t.state().handleEvent({ type: 'pong' } as ServerWsEvent);

    expect(t.api.list).not.toHaveBeenCalled();
  });
});

describe('conexão', () => {
  it('ao conectar recarrega a lista e ressincroniza a sala aberta (sem duplicar)', async () => {
    const t = await openedRoom();
    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(bia, t.key, 'já tinha', {
        id: '00000000-0000-4000-8000-0000000009aa',
        createdAt: at(2),
      }),
    });
    t.api.list.mockClear();
    t.api.history.mockResolvedValue({
      ok: true,
      data: {
        messages: [
          await cipher(bia, t.key, 'perdida', { createdAt: at(3) }),
          await cipher(bia, t.key, 'já tinha', {
            id: '00000000-0000-4000-8000-0000000009aa',
            createdAt: at(2),
          }),
        ],
        nextBefore: null,
      },
    });

    t.state().setConnected(true);
    await vi.waitFor(() => expect(t.texts()).toEqual(['já tinha', 'perdida']));

    expect(t.api.list).toHaveBeenCalled();
    expect(t.state().connected).toBe(true);
  });
});

describe('73. lock', () => {
  it('tudo sai da memória: salas, telas, texto decifrado e chaves', async () => {
    const t = await openedRoom([]);
    await t
      .state()
      .handleEvent({ type: 'message.new', message: await cipher(bia, t.key, 'segredo') });
    await t.state().handleEvent({ type: 'typing', roomId: ROOM, userId: 'bia' });

    t.state().lock();

    expect(t.state().rooms).toEqual([]);
    expect(t.state().views).toEqual({});
    expect(t.state().activeRoomId).toBeNull();
    expect(t.state().loaded).toBe(false);
    expect(JSON.stringify(t.state())).not.toContain('segredo');
    expect(await t.state().send(ROOM, 'oi')).toMatch(/sala/);
    vi.advanceTimersByTime(5000);
  });

  it('as RoomKeys também saem: reabrir sem envelope não acha a chave de antes', async () => {
    const t = await openedRoom();
    t.state().lock();
    t.api.open.mockResolvedValue({
      ok: true,
      data: { ...(await detail(me, [{ version: 1, key: t.key }])), keys: [] },
    });

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('unreadable');
  });
});

describe('loadRooms', () => {
  it('carrega a lista; falha guarda a mensagem e não apaga o que já havia', async () => {
    const t = setup();
    t.api.list.mockResolvedValue({ ok: true, data: [summary()] });
    await t.state().loadRooms();
    expect(t.state()).toMatchObject({ loaded: true, error: null });

    t.api.list.mockResolvedValue({ ok: false, status: null });
    await t.state().loadRooms();

    expect(t.state().rooms).toHaveLength(1);
    expect(t.state().error).toMatch(/tente de novo/);
  });
});

describe('bordas (cobertura dos ramos defensivos)', () => {
  it('a lista fica ordenada pela última mensagem (e pela criação, sem mensagens)', async () => {
    const t = setup();
    t.api.list.mockResolvedValue({
      ok: true,
      data: [
        summary({ id: 'a', createdAt: at(1), lastMessageAt: null }),
        summary({ id: 'b', createdAt: at(0), lastMessageAt: at(5) }),
      ],
    });
    await t.state().loadRooms();
    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(bia, await generateAesKey(), 'x', { roomId: 'a', createdAt: at(9) }),
    });

    expect(t.state().rooms.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('grupo sem nome vai com nome vazio (o servidor recusa); sem uuid injetado usa o do sistema', async () => {
    const api = fakeApi();
    api.create.mockResolvedValue({ ok: false, status: 400 });
    const store = createChatStore({
      api,
      send: () => true,
      self: () => ({ id: me.id, publicKey: me.publicKey, privateKey: me.privateKey }),
    });

    const result = await store.getState().createRoom({ type: 'group', members: [toPublic(bia)] });

    expect(api.create.mock.calls[0]?.[0]).toMatchObject({ type: 'group', name: '' });
    expect(result).toHaveProperty('error');
  });

  it('criar com resposta vazia devolve id vazio; lista vazia não apaga a que existe', async () => {
    const t = setup();
    t.api.create.mockResolvedValue({ ok: true, data: null });
    t.api.list.mockResolvedValue({ ok: true, data: null });

    expect(await t.state().createRoom({ type: 'dm', members: [toPublic(bia)] })).toEqual({
      roomId: '',
    });
    expect(t.state().loaded).toBe(false);
  });

  it('abrir com resposta vazia vira erro na tela', async () => {
    const t = setup();
    t.api.open.mockResolvedValue({ ok: true, data: null });

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('error');
  });

  it('sem chave privada no aparelho a sala abre "ilegível"', async () => {
    const t = setup({ self: () => null });
    t.api.open.mockResolvedValue({
      ok: true,
      data: await detail(me, [{ version: 1, key: await generateAesKey() }]),
    });

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('unreadable');
  });

  it('histórico que falha ao abrir a sala deixa a tela pronta, sem mensagens', async () => {
    const t = await openedRoom();
    t.api.history.mockResolvedValue({ ok: true, data: null });
    t.api.open.mockResolvedValue({
      ok: true,
      data: await detail(me, [{ version: 1, key: t.key }]),
    });

    await t.state().openRoom(ROOM);

    expect(t.view()?.load).toBe('ready');
    expect(t.view()?.messages).toEqual([]);
  });

  it('room.updated com a sala sem tela só recarrega a lista; com falha ao abrir mantém a tela', async () => {
    const t = await openedRoom();
    t.api.list.mockClear();
    await t.state().handleEvent({ type: 'room.updated', roomId: OTHER_ROOM });
    expect(t.api.list).toHaveBeenCalledTimes(1);

    t.api.open.mockResolvedValue({ ok: true, data: null });
    await t.state().handleEvent({ type: 'room.updated', roomId: ROOM });
    expect(t.view()?.load).toBe('ready');
  });

  it('room.removed de uma sala que não está aberta não fecha a atual', async () => {
    const t = await openedRoom();

    await t.state().handleEvent({ type: 'room.removed', roomId: OTHER_ROOM });

    expect(t.state().activeRoomId).toBe(ROOM);
  });

  it('erro do servidor sem envio em voo é ignorado; id sem envio pendente também', async () => {
    const t = await openedRoom();

    await t.state().handleEvent({ type: 'error', code: 'RATE_LIMITED', message: 'x' });

    expect(t.view()?.messages).toEqual([]);
  });

  it('enviar sem a sala aberta falha; tentar de novo de mensagem que não falhou não faz nada', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');
    const id = t.view()?.messages[0]?.id ?? '';

    await t.state().retry(ROOM, id);
    await t.state().retry(OTHER_ROOM, id);

    expect(t.sent).toHaveLength(1);
  });

  it('reenvio depois de STALE_KEY_VERSION que não consegue buscar a sala falha com a mensagem', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');
    t.api.open.mockResolvedValue({ ok: true, data: null });

    await t.state().handleEvent({ type: 'error', code: 'STALE_KEY_VERSION', message: 'x' });

    expect(t.view()?.messages[0]?.status).toBe('failed');
  });

  it('mensagem minha vinda de outro aparelho não soma; de sala sem tela não é decifrada', async () => {
    const t = await openedRoom();
    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(me, t.key, 'do outro aparelho'),
    });
    expect(t.state().rooms[0]?.unreadCount).toBe(0);

    t.api.list.mockResolvedValue({ ok: true, data: [summary(), summary({ id: OTHER_ROOM })] });
    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(bia, t.key, 'fora', { roomId: OTHER_ROOM }),
    });
    expect(t.state().views[OTHER_ROOM]).toBeUndefined();
  });

  it('reconectar sem sala aberta só recarrega a lista; com a sala em erro não sincroniza o histórico', async () => {
    const t = setup();
    t.api.list.mockResolvedValue({ ok: true, data: [summary()] });
    t.state().setConnected(false);
    t.state().setConnected(true);
    await vi.waitFor(() => expect(t.api.list).toHaveBeenCalled());

    t.api.open.mockResolvedValue({ ok: false, status: 500 });
    await t.state().openRoom(ROOM);
    t.api.history.mockClear();
    t.state().setConnected(false);
    t.state().setConnected(true);

    expect(t.api.history).not.toHaveBeenCalled();
  });

  it('cair a conexão só falha o que ainda estava "enviando"', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');
    await t.state().handleEvent({
      type: 'message.new',
      message: await cipher(me, t.key, 'oi', { id: t.view()?.messages[0]?.id ?? '' }),
    });
    t.state().setConnected(true);
    t.state().setConnected(false);

    expect(t.view()?.messages[0]?.status).toBe('sent');
  });
});

describe('bordas 2', () => {
  it('sem uuid injetado o id da mensagem vem do sistema', async () => {
    const api = fakeApi();
    const key = await generateAesKey();
    api.open.mockResolvedValue({ ok: true, data: await detail(me, [{ version: 1, key }]) });
    const sent: ClientWsEvent[] = [];
    const store = createChatStore({
      api,
      send: (event) => {
        sent.push(event);
        return true;
      },
      self: () => ({ id: me.id, publicKey: me.publicKey, privateKey: me.privateKey }),
    });
    await store.getState().openRoom(ROOM);

    await store.getState().send(ROOM, 'oi');

    expect(sent[0]).toMatchObject({ type: 'message.send' });
    expect((sent[0] as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('tentar de novo uma entre várias mensagens: a que falha de novo continua "falhou"', async () => {
    const t = await openedRoom([], null, { send: () => false });
    await t.state().send(ROOM, 'um');
    await t.state().send(ROOM, 'dois');
    const [first] = t.view()?.messages ?? [];

    await t.state().retry(ROOM, first?.id ?? '');

    expect(t.view()?.messages.map((m) => m.status)).toEqual(['failed', 'failed']);
  });

  it('abrir uma sala zera só o contador dela; mensagem de sala fechada com texto já na tela é lida', async () => {
    const t = await openedRoom();
    t.api.list.mockResolvedValue({
      ok: true,
      data: [summary({ unreadCount: 3 }), summary({ id: OTHER_ROOM, unreadCount: 2 })],
    });
    await t.state().loadRooms();
    await t.state().openRoom(ROOM);
    expect(t.state().rooms.map((r) => r.unreadCount)).toEqual([0, 2]);

    await t.state().send(ROOM, 'oi');
    const id = t.view()?.messages[0]?.id ?? '';
    t.state().closeRoom();
    await t
      .state()
      .handleEvent({ type: 'message.new', message: await cipher(me, t.key, 'oi', { id }) });
    expect(t.view()?.messages[0]?.status).toBe('sent');
  });
});

describe('71b. changeMembers abaixo do mínimo', () => {
  it('um grupo precisa de pelo menos 2 pessoas: mensagem clara, sem gerar chave nem ir à rede', async () => {
    const t = await openedRoom();

    const result = await t.state().changeMembers(ROOM, [toPublic(me)]);

    expect(result).toBe('um grupo precisa de pelo menos 2 pessoas.');
    expect(t.api.changeMembers).not.toHaveBeenCalled();
  });
});

describe('72. removeRoom (excluir grupo)', () => {
  it('chama a API, tira a sala da lista, esquece a chave e fecha a tela', async () => {
    const t = await openedRoom();

    const error = await t.state().removeRoom(ROOM);

    expect(error).toBeNull();
    expect(t.api.remove).toHaveBeenCalledWith(ROOM);
    expect(t.state().rooms).toEqual([]);
    expect(t.view()).toBeUndefined();
    expect(t.state().activeRoomId).toBeNull();
  });

  it('se a API recusa, devolve a mensagem e a sala continua', async () => {
    const t = await openedRoom();
    t.api.remove.mockResolvedValue({ ok: false, status: 403, code: 'NOT_OWNER' });

    const error = await t.state().removeRoom(ROOM);

    expect(error).toBe('só quem criou a sala pode fazer isso.');
    expect(t.state().rooms.map((r) => r.id)).toContain(ROOM);
    expect(t.view()).toBeDefined();
  });
});

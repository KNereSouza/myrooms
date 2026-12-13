import {
  decryptAttachment,
  decryptAttachmentMeta,
  encryptAttachment,
  encryptAttachmentMeta,
  encryptMessage,
  exportPublicKey,
  generateAesKey,
  generateIdentityKeyPair,
  importPublicKey,
  sealRoomKey,
} from '@myrooms/crypto-core';
import {
  type ClientWsEvent,
  type EncryptedMessage,
  MAX_ATTACHMENT_BYTES,
  type RoomDetail,
  type RoomSummary,
} from '@myrooms/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomsApi } from '../../src/api/rooms-api';
import type { StorageApi } from '../../src/chat/attachments';
import { createChatStore } from '../../src/chat/chat-store';

/** Spec `anexos.md`, linhas 33 a 44. Criptografia real (WebCrypto); só a rede e o bucket são simulados. */
const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const at = (n: number) => new Date(Date.UTC(2026, 11, 12, 10, 0, n)).toISOString();
let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;
const ok = <T>(data: T) => Promise.resolve({ ok: true as const, data });
const bytes = (n: number) => new Uint8Array(n).map((_, i) => i % 251);
type Send = Extract<ClientWsEvent, { type: 'message.send' }>;

interface Person {
  id: string;
  name: string;
  publicKey: string;
  privateKey: CryptoKey;
}
let me: Person;
let bia: Person;
beforeEach(async () => {
  counter = 0;
  const make = async (id: string, name: string): Promise<Person> => {
    const pair = await generateIdentityKeyPair();
    return {
      id,
      name,
      publicKey: await exportPublicKey(pair.publicKey),
      privateKey: pair.privateKey,
    };
  };
  [me, bia] = await Promise.all([make('me', 'Ana'), make('bia', 'Bia')]);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(() => vi.useRealTimers());

const toPublic = (p: Person) => ({ id: p.id, name: p.name, image: null, publicKey: p.publicKey });

async function detail(keys: { version: number; key: CryptoKey }[]): Promise<RoomDetail> {
  return {
    id: ROOM,
    name: null,
    type: 'dm',
    ownerId: 'me',
    keyVersion: Math.max(...keys.map((k) => k.version)),
    createdAt: at(0),
    members: [toPublic(me), toPublic(bia)],
    keys: await Promise.all(
      keys.map(async (k) => ({
        keyVersion: k.version,
        encryptedRoomKey: await sealRoomKey(k.key, await importPublicKey(me.publicKey)),
      })),
    ),
  };
}

const summary = (): RoomSummary => ({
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
});

/** O bucket de mentira: guarda os blobs por chave de objeto e atende `GET` por URL. */
function fakeBucket() {
  const blobs = new Map<string, Uint8Array<ArrayBuffer>>();
  const issued: string[] = [];
  const storage = {
    presign: vi.fn<StorageApi['presign']>((input) => {
      const key = input.op === 'put' ? `rooms/${ROOM}/${uuid()}` : input.key;
      if (input.op === 'put') {
        issued.push(key);
      }
      return ok({
        url: `http://bucket.test/${key}`,
        key,
        expiresAt: at(30),
        headers: { 'content-type': 'application/octet-stream' },
      });
    }),
    put: vi.fn<StorageApi['put']>((target, blob) => {
      blobs.set(target.key, blob);
      return Promise.resolve(true);
    }),
    get: vi.fn<StorageApi['get']>((url) => {
      const blob = blobs.get(url.replace('http://bucket.test/', ''));
      return Promise.resolve(blob ? { status: 200, bytes: blob } : { status: 404, bytes: null });
    }),
  };
  return { storage, blobs, issued };
}

async function openedRoom(withStorage = true) {
  const api = {
    list: vi.fn<RoomsApi['list']>(() => ok([summary()])),
    open: vi.fn<RoomsApi['open']>(),
    create: vi.fn<RoomsApi['create']>(),
    changeMembers: vi.fn<RoomsApi['changeMembers']>(() => ok(null)),
    remove: vi.fn<RoomsApi['remove']>(() => ok(null)),
    markRead: vi.fn<RoomsApi['markRead']>(() => ok(null)),
    history: vi.fn<RoomsApi['history']>(() => ok({ messages: [], nextBefore: null })),
  };
  const sent: ClientWsEvent[] = [];
  const bucket = fakeBucket();
  const store = createChatStore({
    api,
    send: (event) => {
      sent.push(event);
      return true;
    },
    self: () => ({ id: me.id, publicKey: me.publicKey, privateKey: me.privateKey }),
    ...(withStorage ? { storage: bucket.storage } : {}),
    uuid,
  });
  const key = await generateAesKey();
  api.open.mockResolvedValue({ ok: true, data: await detail([{ version: 1, key }]) });
  await store.getState().loadRooms();
  await store.getState().openRoom(ROOM);
  const messages = () => store.getState().views[ROOM]?.messages ?? [];
  const sends = () => sent.filter((e): e is Send => e.type === 'message.send');
  return { api, sent, sends, store, state: () => store.getState(), key, messages, ...bucket };
}
type Room = Awaited<ReturnType<typeof openedRoom>>;

const file = (
  over: Partial<{ name: string; mime: string; bytes: Uint8Array<ArrayBuffer> }> = {},
) => ({
  name: 'foto.png',
  mime: 'image/png',
  bytes: bytes(2000),
  ...over,
});

/** Uma mensagem com anexo, como chega do servidor (e o blob já no bucket). */
async function incoming(t: Room, over: { name?: string; size?: number; caption?: string } = {}) {
  const fileKey = await generateAesKey();
  const attachmentKey = `rooms/${ROOM}/${uuid()}`;
  const plain = bytes(over.size ?? 3000);
  t.blobs.set(
    attachmentKey,
    await encryptAttachment(fileKey, { roomId: ROOM, attachmentKey }, plain),
  );
  const payload = await encryptMessage(
    t.key,
    { roomId: ROOM, keyVersion: 1, senderId: 'bia' },
    over.caption ?? 'olha isso',
  );
  const message: EncryptedMessage = {
    id: uuid(),
    roomId: ROOM,
    senderId: 'bia',
    keyVersion: 1,
    ciphertext: payload.ciphertext,
    iv: payload.iv,
    attachmentKey,
    attachmentMetaEncrypted: await encryptAttachmentMeta(
      t.key,
      { roomId: ROOM, keyVersion: 1, senderId: 'bia', attachmentKey },
      { name: over.name ?? 'planta.pdf', mime: 'application/pdf', size: plain.length, fileKey },
    ),
    createdAt: at(5),
  };
  return { message, plain, fileKey, attachmentKey };
}
const deliver = (t: Room, message: EncryptedMessage) =>
  t.state().handleEvent({ type: 'message.new', message });

/** O `message.new` que o servidor devolveria para o `message.send` do próprio cliente. */
const echo = (event: Send): EncryptedMessage => ({
  id: event.id,
  roomId: event.roomId,
  senderId: 'me',
  keyVersion: event.keyVersion,
  ciphertext: event.ciphertext,
  iv: event.iv,
  attachmentKey: event.attachmentKey ?? null,
  attachmentMetaEncrypted: event.attachmentMetaEncrypted ?? null,
  createdAt: at(9),
});

describe('33. attach: arquivo grande demais', () => {
  it('recusa na hora, sem mensagem, sem cifrar e sem rede', async () => {
    const t = await openedRoom();
    const big = {
      name: 'a.bin',
      mime: '',
      bytes: { length: MAX_ATTACHMENT_BYTES + 1 } as Uint8Array<ArrayBuffer>,
    };

    const error = await t.state().attach(ROOM, big, '');

    expect(error).toBe('arquivo grande demais (máx. 100 MB).');
    expect(t.messages()).toHaveLength(0);
    expect(t.storage.presign).not.toHaveBeenCalled();
    expect(t.sent).toHaveLength(0);
  });

  it('legenda longa demais, sala fechada e sem armazenamento também recusam', async () => {
    const t = await openedRoom();
    expect(await t.state().attach(ROOM, file(), 'a'.repeat(4001))).toMatch(/4\.000/);
    expect(await t.state().attach('outra-sala', file(), '')).toMatch(/não está aberta/);
    const bare = await openedRoom(false);
    expect(await bare.state().attach(ROOM, file(), '')).toMatch(/anexos/);
    expect(t.messages()).toHaveLength(0);
  });
});

describe('34. attach: o fluxo completo', () => {
  it('aparece na hora como "enviando", pede o put, faz o PUT e só então envia a mensagem', async () => {
    const t = await openedRoom();
    let release: () => void = () => undefined;
    t.storage.put.mockImplementationOnce(
      (target, blob) =>
        new Promise<boolean>((resolve) => {
          release = () => {
            t.blobs.set(target.key, blob);
            resolve(true);
          };
        }),
    );

    const pendingAttach = t.state().attach(ROOM, file(), 'olha');
    await vi.waitFor(() => expect(t.storage.put).toHaveBeenCalled());

    expect(t.messages()[0]).toMatchObject({
      status: 'sending',
      text: 'olha',
      senderId: 'me',
      attachment: {
        name: 'foto.png',
        mime: 'image/png',
        size: 2000,
        unreadable: false,
        transfer: 'idle',
      },
    });
    expect(t.sends()).toHaveLength(0);

    release();
    expect(await pendingAttach).toBeNull();
    expect(t.sends()).toHaveLength(1);
  });

  it('a mensagem leva a chave do objeto e os metadados cifrados; a legenda vai como texto normal', async () => {
    const t = await openedRoom();

    await t.state().attach(ROOM, file({ name: 'planta.pdf', mime: 'application/pdf' }), 'veja');

    const [event] = t.sends();
    const attachmentKey = t.issued[0] ?? '';
    expect(event).toMatchObject({ roomId: ROOM, keyVersion: 1, attachmentKey });
    const meta = await decryptAttachmentMeta(
      t.key,
      { roomId: ROOM, keyVersion: 1, senderId: 'me', attachmentKey },
      event?.attachmentMetaEncrypted ?? '',
    );
    expect(meta).toMatchObject({ name: 'planta.pdf', mime: 'application/pdf', size: 2000 });
    const blob = t.blobs.get(attachmentKey) as Uint8Array<ArrayBuffer>;
    expect(await decryptAttachment(meta.fileKey, { roomId: ROOM, attachmentKey }, blob)).toEqual(
      bytes(2000),
    );
    expect(blob).toHaveLength(2028);
  });

  it('o mesmo id vira "enviada" com o message.new, e o cartão continua lá', async () => {
    const t = await openedRoom();
    await t.state().attach(ROOM, file(), 'olha');
    const [event] = t.sends();

    await deliver(t, echo(event as Send));

    expect(t.messages()).toHaveLength(1);
    expect(t.messages()[0]).toMatchObject({
      id: event?.id,
      status: 'sent',
      text: 'olha',
      attachment: { name: 'foto.png', size: 2000, unreadable: false },
    });
  });

  it('sem legenda: a mensagem vai com texto vazio', async () => {
    const t = await openedRoom();

    expect(await t.state().attach(ROOM, file(), '   ')).toBeNull();

    expect(t.messages()[0]?.text).toBe('');
    expect(t.sends()).toHaveLength(1);
  });

  it('um nome gigante é cortado em 255 caracteres e o vazio vira "arquivo"', async () => {
    const t = await openedRoom();

    await t.state().attach(ROOM, file({ name: 'a'.repeat(400) }), '');
    await t.state().attach(ROOM, file({ name: '  ' }), '');

    expect(t.messages().map((m) => m.attachment?.name.length)).toEqual([255, 7]);
    expect(t.messages().map((m) => m.status)).toEqual(['sending', 'sending']);
  });

  it('metadados grandes demais para os 2 KB: falha com a mensagem, sem travar', async () => {
    const t = await openedRoom();

    await t.state().attach(ROOM, file({ name: '\u0001'.repeat(255) }), '');

    expect(t.messages()[0]).toMatchObject({
      status: 'failed',
      error: expect.stringMatching(/arquivo/),
    });
    expect(t.sends()).toHaveLength(0);
  });
});

describe('35. presign falha', () => {
  it.each([
    [429, 'RATE_LIMITED', /espere/],
    [403, 'NOT_FRIENDS', /amigos/],
    [404, 'NOT_FOUND', /sala/],
  ])('%i: a mensagem falha com o motivo e nada é enviado', async (status, code, text) => {
    const t = await openedRoom();
    t.storage.presign.mockResolvedValueOnce({ ok: false, status, code });

    await t.state().attach(ROOM, file(), 'oi');

    expect(t.messages()[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(text) });
    expect(t.storage.put).not.toHaveBeenCalled();
    expect(t.sends()).toHaveLength(0);
  });

  it('[tentar de novo] refaz o fluxo com o MESMO id e uma chave nova', async () => {
    const t = await openedRoom();
    t.storage.presign.mockResolvedValueOnce({ ok: false, status: 429, code: 'RATE_LIMITED' });
    await t.state().attach(ROOM, file(), 'oi');
    const id = t.messages()[0]?.id ?? '';

    await t.state().retry(ROOM, id);

    expect(t.messages()).toHaveLength(1);
    expect(t.messages()[0]).toMatchObject({ id, status: 'sending', text: 'oi' });
    expect(t.messages()[0]).not.toHaveProperty('error');
    expect(t.sends()).toHaveLength(1);
    expect(t.sends()[0]).toMatchObject({ id, attachmentKey: t.issued[0] });
    expect(t.storage.presign).toHaveBeenCalledTimes(2);
  });
});

describe('36. o PUT falha ou a conexão cai', () => {
  it('PUT recusado: "falhou", nada é anexado; tentar de novo refaz o PUT com chave nova', async () => {
    const t = await openedRoom();
    t.storage.put.mockResolvedValueOnce(false);
    await t.state().attach(ROOM, file(), 'oi');
    const id = t.messages()[0]?.id ?? '';

    expect(t.messages()[0]).toMatchObject({
      status: 'failed',
      error: expect.stringMatching(/enviar o arquivo/),
    });
    expect(t.sends()).toHaveLength(0);

    await t.state().retry(ROOM, id);

    expect(t.storage.put).toHaveBeenCalledTimes(2);
    expect(t.issued).toHaveLength(2);
    expect(t.sends()[0]).toMatchObject({ id, attachmentKey: t.issued[1] });
  });

  it('a conexão cai durante o envio: "falhou", e quando o PUT termina nada é enviado', async () => {
    const t = await openedRoom();
    let finish: (v: boolean) => void = () => undefined;
    t.storage.put.mockImplementationOnce(
      () =>
        new Promise<boolean>((r) => {
          finish = r;
        }),
    );
    const run = t.state().attach(ROOM, file(), 'oi');
    await vi.waitFor(() => expect(t.storage.put).toHaveBeenCalled());

    t.state().setConnected(false);
    finish(true);
    await run;

    expect(t.messages()[0]?.status).toBe('failed');
    expect(t.sends()).toHaveLength(0);
  });

  it('cai, a pessoa toca em [tentar de novo] e o PUT antigo termina depois: UMA mensagem só', async () => {
    const t = await openedRoom();
    let finishOld: (v: boolean) => void = () => undefined;
    t.storage.put.mockImplementationOnce(
      () =>
        new Promise<boolean>((r) => {
          finishOld = r;
        }),
    );
    const first = t.state().attach(ROOM, file(), 'oi');
    await vi.waitFor(() => expect(t.storage.put).toHaveBeenCalled());
    t.state().setConnected(false);
    const id = t.messages()[0]?.id ?? '';
    await t.state().retry(ROOM, id);
    expect(t.sends()).toHaveLength(1);

    finishOld(true);
    await first;

    expect(t.sends()).toHaveLength(1);
    expect(t.sends()[0]).toMatchObject({ id, attachmentKey: t.issued[1] });
  });

  it('o servidor recusa o anexo (INVALID_ATTACHMENT): "falhou" com o motivo', async () => {
    const t = await openedRoom();
    await t.state().attach(ROOM, file(), 'oi');

    await t.state().handleEvent({ type: 'error', code: 'INVALID_ATTACHMENT', message: 'x' });

    expect(t.messages()[0]).toMatchObject({
      status: 'failed',
      error: expect.stringMatching(/arquivo não chegou/),
    });
  });

  it('o message.send sem socket (offline) falha e o arquivo continua guardado para tentar de novo', async () => {
    const t = await openedRoom();
    t.sent.length = 0;
    const offline = createChatStore({
      api: t.api,
      send: () => false,
      self: () => ({ id: me.id, publicKey: me.publicKey, privateKey: me.privateKey }),
      storage: t.storage,
      uuid,
    });
    await offline.getState().openRoom(ROOM);

    await offline.getState().attach(ROOM, file(), 'oi');

    expect(offline.getState().views[ROOM]?.messages[0]).toMatchObject({
      status: 'failed',
      error: expect.stringMatching(/sem conexão/),
    });
  });
});

describe('37. STALE_KEY_VERSION com anexo', () => {
  it('recifra só os metadados com a chave nova e reenvia UMA vez; o blob não muda', async () => {
    const t = await openedRoom();
    await t.state().attach(ROOM, file(), 'oi');
    const [first] = t.sends();
    const key2 = await generateAesKey();
    t.api.open.mockResolvedValue({ ok: true, data: await detail([{ version: 2, key: key2 }]) });

    await t.state().handleEvent({
      type: 'error',
      code: 'STALE_KEY_VERSION',
      message: 'x',
      currentKeyVersion: 2,
    });

    const second = t.sends()[1] as Send;
    expect(second).toMatchObject({
      id: first?.id,
      keyVersion: 2,
      attachmentKey: first?.attachmentKey,
    });
    expect(second.attachmentMetaEncrypted).not.toBe(first?.attachmentMetaEncrypted);
    const meta = await decryptAttachmentMeta(
      key2,
      { roomId: ROOM, keyVersion: 2, senderId: 'me', attachmentKey: second.attachmentKey ?? '' },
      second.attachmentMetaEncrypted ?? '',
    );
    expect(meta.name).toBe('foto.png');
    expect(t.storage.put).toHaveBeenCalledTimes(1);
    expect(t.storage.presign).toHaveBeenCalledTimes(1);
    expect(t.messages()[0]?.status).toBe('sending');

    await t.state().handleEvent({
      type: 'error',
      code: 'STALE_KEY_VERSION',
      message: 'x',
      currentKeyVersion: 3,
    });

    expect(t.sends()).toHaveLength(2);
    expect(t.messages()[0]).toMatchObject({ status: 'failed' });
  });
});

describe('38 e 39. receber mensagem com anexo', () => {
  it('decifra os metadados e mostra o cartão SEM baixar o blob; a legenda segue normal', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t, { name: 'planta.pdf', size: 3000, caption: 'olha isso' });

    await deliver(t, message);

    expect(t.messages()[0]).toMatchObject({
      text: 'olha isso',
      unreadable: false,
      attachment: {
        name: 'planta.pdf',
        mime: 'application/pdf',
        size: 3000,
        unreadable: false,
        transfer: 'idle',
      },
    });
    expect(t.storage.presign).not.toHaveBeenCalled();
    expect(t.storage.get).not.toHaveBeenCalled();
  });

  it('o histórico também traz o cartão', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    t.api.history.mockResolvedValue({ ok: true, data: { messages: [message], nextBefore: null } });

    await t.state().openRoom(ROOM);

    expect(t.messages()[0]?.attachment).toMatchObject({ name: 'planta.pdf', unreadable: false });
  });

  it('mensagem sem anexo não ganha cartão', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'oi');

    expect(t.messages()[0]).not.toHaveProperty('attachment');
  });

  it.each([
    [
      'metadados de outra mensagem (AAD)',
      async (t: Room, m: EncryptedMessage) => ({
        ...m,
        attachmentKey: `rooms/${ROOM}/${uuid()}`,
        attachmentMetaEncrypted: m.attachmentMetaEncrypted,
        t,
      }),
    ],
    [
      'metadados adulterados',
      async (_t: Room, m: EncryptedMessage) => ({
        ...m,
        attachmentMetaEncrypted: `${(m.attachmentMetaEncrypted ?? '').slice(0, 20)}AAAA${(m.attachmentMetaEncrypted ?? '').slice(24)}`,
      }),
    ],
    [
      'chave sem metadados',
      async (_t: Room, m: EncryptedMessage) => ({ ...m, attachmentMetaEncrypted: null }),
    ],
    [
      'metadados Base64 inválido',
      async (_t: Room, m: EncryptedMessage) => ({ ...m, attachmentMetaEncrypted: '***' }),
    ],
    [
      'versão de chave que não temos',
      async (_t: Room, m: EncryptedMessage) => ({ ...m, keyVersion: 7 }),
    ],
  ])('39. %s: cartão ilegível e a lista não quebra', async (_n, mutate) => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    const ok1 = await incoming(t, { name: 'boa.txt', caption: 'normal' });

    await deliver(t, (await mutate(t, message)) as EncryptedMessage);
    await deliver(t, { ...ok1.message, createdAt: at(8) });

    expect(t.messages()).toHaveLength(2);
    expect(t.messages()[0]?.attachment).toMatchObject({ unreadable: true });
    expect(t.messages()[1]?.attachment).toMatchObject({ unreadable: false, name: 'boa.txt' });
    const result = await t.state().download(ROOM, t.messages()[0]?.id ?? '');
    expect(result.ok).toBe(false);
  });
});

describe('40 a 42. download', () => {
  it('pede o get, baixa, decifra e devolve nome, tipo e bytes; estados baixando → pronto', async () => {
    const t = await openedRoom();
    const { message, plain } = await incoming(t, { name: 'planta.pdf', size: 3000 });
    await deliver(t, message);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    t.storage.get.mockImplementationOnce(async (url) => {
      await gate;
      return { status: 200, bytes: t.blobs.get(url.replace('http://bucket.test/', '')) ?? null };
    });

    const run = t.state().download(ROOM, message.id);
    await vi.waitFor(() => expect(t.messages()[0]?.attachment?.transfer).toBe('downloading'));
    release();
    const result = await run;

    expect(result).toEqual({
      ok: true,
      file: { name: 'planta.pdf', mime: 'application/pdf', bytes: plain },
    });
    expect(t.messages()[0]?.attachment).toMatchObject({ transfer: 'ready' });
    expect(t.messages()[0]?.attachment).not.toHaveProperty('error');
    expect(t.storage.presign).toHaveBeenCalledWith({
      op: 'get',
      roomId: ROOM,
      key: message.attachmentKey,
    });
  });

  it('só o cartão da mensagem baixada muda; as outras da conversa ficam como estão', async () => {
    const t = await openedRoom();
    const a = await incoming(t, { name: 'a.pdf' });
    const b = await incoming(t, { name: 'b.pdf' });
    await deliver(t, a.message);
    await deliver(t, { ...b.message, createdAt: at(6) });
    await t.state().send(ROOM, 'só texto');

    await t.state().download(ROOM, a.message.id);

    expect(t.messages().map((m) => m.attachment?.transfer)).toEqual(['ready', 'idle', undefined]);
  });

  it('baixa também o anexo que a própria pessoa enviou (depois do message.new)', async () => {
    const t = await openedRoom();
    await t.state().attach(ROOM, file(), 'oi');
    await deliver(t, echo(t.sends()[0] as Send));

    const result = await t.state().download(ROOM, t.sends()[0]?.id ?? '');

    expect(result).toMatchObject({ ok: true, file: { name: 'foto.png', bytes: bytes(2000) } });
  });

  it('41. blob adulterado: "falhou" com "arquivo corrompido" e nenhum byte', async () => {
    const t = await openedRoom();
    const { message, attachmentKey } = await incoming(t);
    await deliver(t, message);
    const blob = t.blobs.get(attachmentKey) as Uint8Array<ArrayBuffer>;
    blob[40] = (blob[40] ?? 0) ^ 1;

    const result = await t.state().download(ROOM, message.id);

    expect(result).toEqual({ ok: false, error: 'arquivo corrompido.' });
    expect(t.messages()[0]?.attachment).toMatchObject({
      transfer: 'failed',
      error: 'arquivo corrompido.',
    });
  });

  it('falhou uma vez, funciona na seguinte (o estado volta a "pronto" e o erro some)', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    await deliver(t, message);
    t.storage.get.mockResolvedValueOnce({ status: 500, bytes: null });
    expect((await t.state().download(ROOM, message.id)).ok).toBe(false);
    expect(t.messages()[0]?.attachment).toMatchObject({ transfer: 'failed' });

    expect((await t.state().download(ROOM, message.id)).ok).toBe(true);

    expect(t.messages()[0]?.attachment).toMatchObject({ transfer: 'ready' });
    expect(t.messages()[0]?.attachment).not.toHaveProperty('error');
  });

  it('42. URL expirada (403): pede de novo e tenta uma vez', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    await deliver(t, message);
    t.storage.get.mockResolvedValueOnce({ status: 403, bytes: null });

    expect((await t.state().download(ROOM, message.id)).ok).toBe(true);

    expect(t.storage.presign).toHaveBeenCalledTimes(2);
  });

  it('um segundo toque durante o download não baixa de novo', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    await deliver(t, message);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    t.storage.presign.mockImplementationOnce(async (input) => {
      await gate;
      return ok({
        url: `http://bucket.test/${input.op === 'get' ? input.key : ''}`,
        key: '',
        expiresAt: at(30),
        headers: {},
      });
    });

    const first = t.state().download(ROOM, message.id);
    const second = await t.state().download(ROOM, message.id);
    release();
    await first;

    expect(second.ok).toBe(false);
    expect(t.storage.presign).toHaveBeenCalledTimes(1);
  });

  it('mensagem que não existe, sem anexo, de outra sala ou sem armazenamento: erro sem rede', async () => {
    const t = await openedRoom();
    await t.state().send(ROOM, 'só texto');
    const plainId = t.messages()[0]?.id ?? '';
    const { message } = await incoming(t);
    await deliver(t, message);
    const bare = await openedRoom(false);
    const { message: other } = await incoming(bare);
    await deliver(bare, other);

    for (const result of [
      await t.state().download(ROOM, 'nao-existe'),
      await t.state().download(ROOM, plainId),
      await t.state().download('outra-sala', message.id),
      await bare.state().download(ROOM, other.id),
    ]) {
      expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/anexo/) });
    }
    expect(t.storage.presign).not.toHaveBeenCalled();
  });
});

describe('44. lock', () => {
  it('esquece FileKeys, metadados e cartões: não dá mais para baixar nem antes de reabrir a sala', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    await deliver(t, message);

    t.state().lock();

    expect(t.state().views).toEqual({});
    const result = await t.state().download(ROOM, message.id);
    expect(result).toMatchObject({ ok: false });
    expect(t.storage.presign).not.toHaveBeenCalled();
  });

  it('lock durante o download: não entrega os bytes', async () => {
    const t = await openedRoom();
    const { message } = await incoming(t);
    await deliver(t, message);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    t.storage.get.mockImplementationOnce(async (url) => {
      await gate;
      return { status: 200, bytes: t.blobs.get(url.replace('http://bucket.test/', '')) ?? null };
    });

    const run = t.state().download(ROOM, message.id);
    await vi.waitFor(() => expect(t.storage.get).toHaveBeenCalled());
    t.state().lock();
    release();

    expect(await run).toMatchObject({ ok: false });
  });

  it('lock durante o envio: nada é enviado depois e o arquivo some da memória', async () => {
    const t = await openedRoom();
    let finish: (v: boolean) => void = () => undefined;
    t.storage.put.mockImplementationOnce(
      () =>
        new Promise<boolean>((r) => {
          finish = r;
        }),
    );
    const run = t.state().attach(ROOM, file(), 'oi');
    await vi.waitFor(() => expect(t.storage.put).toHaveBeenCalled());

    t.state().lock();
    finish(true);
    await run;

    expect(t.sends()).toHaveLength(0);
  });

  it('sala excluída durante o envio: nada é enviado', async () => {
    const t = await openedRoom();
    let finish: (v: boolean) => void = () => undefined;
    t.storage.put.mockImplementationOnce(
      () =>
        new Promise<boolean>((r) => {
          finish = r;
        }),
    );
    const run = t.state().attach(ROOM, file(), 'oi');
    await vi.waitFor(() => expect(t.storage.put).toHaveBeenCalled());

    await t.state().handleEvent({ type: 'room.removed', roomId: ROOM });
    finish(true);
    await run;

    expect(t.sends()).toHaveLength(0);
  });
});

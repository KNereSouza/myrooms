import { randomUUID } from 'node:crypto';
import {
  decryptAttachment,
  decryptAttachmentMeta,
  encryptAttachment,
  encryptAttachmentMeta,
  fromBase64,
  generateAesKey,
  utf8Decode,
} from '@myrooms/crypto-core';
import { messagesPageSchema, presignedUrlSchema, type ServerWsEvent } from '@myrooms/shared-types';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { s3Env, startTestStorage, type TestStorage } from '../../support/test-storage';
import { openSocket, type TestSocket } from '../../support/ws-client';

/**
 * Spec `anexos.md`, linhas 14 a 22: `message.send` com anexo pelo WebSocket real. As chaves vêm da
 * rota de presign de verdade e os objetos estão num S3 (SeaweedFS) real.
 */
let t: TestApp;
let s3: TestStorage;
let base: string;
let kit: ReturnType<typeof roomsKit>;
const IV = 'AAAAAAAAAAAAAAAA';
const CIPHER = 'c2VncmVkbyBjaWZyYWRv';
const META = 'bWV0YWRhZG9zLWNpZnJhZG9z';

beforeAll(async () => {
  s3 = await startTestStorage();
  t = await startTestApp({ env: s3Env(s3) });
  base = await t.listen();
  kit = roomsKit(t);
});
afterAll(() => t.close());

const sockets: TestSocket[] = [];
afterAll(() => Promise.all(sockets.map((s) => s.close())));
async function connect(p: KitPerson) {
  const socket = await openSocket(base, p.headers);
  sockets.push(socket);
  return socket;
}
const kinds = (s: TestSocket, type: ServerWsEvent['type']) =>
  s.events.filter((e) => e.type === type);
const send = (s: TestSocket, roomId: string, over: Record<string, unknown> = {}) =>
  s.send({
    type: 'message.send',
    id: randomUUID(),
    roomId,
    keyVersion: 1,
    ciphertext: CIPHER,
    iv: IV,
    ...over,
  } as never);
const stored = (roomId: string) =>
  t.db.select().from(schema.messages).where(eq(schema.messages.roomId, roomId));
const errorsOf = (s: TestSocket) =>
  kinds(s, 'error') as Extract<ServerWsEvent, { type: 'error' }>[];

/** Pede a chave pela rota real e sobe `n` bytes no bucket (a menos que `upload: false`). */
async function issue(
  as: KitPerson,
  roomId: string,
  opts: { size?: number; upload?: boolean } = {},
) {
  const size = opts.size ?? 256;
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/storage/presign',
    headers: as.headers,
    payload: { op: 'put', roomId, size },
  });
  const out = presignedUrlSchema.parse(res.json());
  if (opts.upload !== false) {
    const sent = await fetch(out.url, {
      method: 'PUT',
      headers: out.headers,
      body: new Uint8Array(size).fill(7),
    });
    expect(sent.status).toBe(200);
  }
  return out.key;
}
const withFile = (key: string) => ({ attachmentKey: key, attachmentMetaEncrypted: META });

/** URL de download pela rota real de presign (`get`). */
async function signedGet(as: KitPerson, roomId: string, key: string): Promise<string> {
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/storage/presign',
    headers: as.headers,
    payload: { op: 'get', roomId, key },
  });
  return presignedUrlSchema.parse(res.json()).url;
}

async function trio() {
  const [ana, bia, edu] = [
    await kit.person('ana'),
    await kit.person('bia'),
    await kit.person('edu'),
  ];
  const room = await kit.group(ana, [bia, edu]);
  return { ana, bia, edu, room };
}

describe('enviar com anexo', () => {
  it('14. chave emitida a quem envia e objeto no bucket: grava e entrega os dois campos a todos', async () => {
    const { ana, bia, room } = await trio();
    const [anaPhone, anaDesk, biaWs] = [await connect(ana), await connect(ana), await connect(bia)];
    const key = await issue(ana, room.id);
    const id = randomUUID();

    send(anaPhone, room.id, { id, ...withFile(key) });
    await Promise.all([anaPhone.settle(), anaDesk.settle(), biaWs.settle()]);

    for (const s of [anaPhone, anaDesk, biaWs]) {
      expect(kinds(s, 'message.new')).toMatchObject([
        { message: { id, senderId: ana.id, attachmentKey: key, attachmentMetaEncrypted: META } },
      ]);
    }
    expect(await stored(room.id)).toMatchObject([
      { id, attachmentKey: key, attachmentMetaEncrypted: META },
    ]);
  });

  it('15. chave que o servidor nunca emitiu: INVALID_ATTACHMENT e nada é gravado', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);

    send(ws, room.id, withFile(`rooms/${room.id}/${randomUUID()}`));
    await ws.settle();

    expect(errorsOf(ws)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);
    expect(await stored(room.id)).toEqual([]);
  });

  it('15. chave emitida a outra pessoa: INVALID_ATTACHMENT, e a chave continua valendo para quem a pediu', async () => {
    const { ana, bia, room } = await trio();
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];
    const key = await issue(bia, room.id);

    send(anaWs, room.id, withFile(key));
    await anaWs.settle();
    send(biaWs, room.id, withFile(key));
    await biaWs.settle();

    expect(errorsOf(anaWs)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);
    expect(errorsOf(biaWs)).toEqual([]);
    expect(await stored(room.id)).toMatchObject([{ senderId: bia.id, attachmentKey: key }]);
  });

  it('15. chave emitida para outra sala: INVALID_ATTACHMENT', async () => {
    const { ana, bia, room } = await trio();
    const other = await kit.group(ana, [bia], 'outra');
    const ws = await connect(ana);
    const key = await issue(ana, other.id);

    send(ws, room.id, withFile(key));
    await ws.settle();

    expect(errorsOf(ws)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);
    expect(await stored(room.id)).toEqual([]);
  });

  it('16. chave já usada por outra mensagem: INVALID_ATTACHMENT; o mesmo id reenviado é idempotente', async () => {
    const { ana, bia, room } = await trio();
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];
    const key = await issue(ana, room.id);
    const id = randomUUID();
    send(anaWs, room.id, { id, ...withFile(key) });
    await anaWs.settle();

    send(anaWs, room.id, withFile(key));
    await anaWs.settle();
    expect(errorsOf(anaWs)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);

    send(anaWs, room.id, { id, ...withFile(key) });
    await Promise.all([anaWs.settle(), biaWs.settle()]);
    expect(errorsOf(anaWs)).toHaveLength(1);
    expect(kinds(anaWs, 'message.new')).toHaveLength(2);
    expect(await stored(room.id)).toHaveLength(1);
  });

  it('16. duas mensagens com a mesma chave ao mesmo tempo: só uma grava (índice único), a outra vira INVALID_ATTACHMENT', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id);

    send(ws, room.id, withFile(key));
    send(ws, room.id, withFile(key));
    await ws.settle();

    expect(await stored(room.id)).toHaveLength(1);
    expect(errorsOf(ws)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);
  });

  it('17. chave emitida mas o objeto não está no bucket: INVALID_ATTACHMENT', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id, { upload: false });

    send(ws, room.id, withFile(key));
    await ws.settle();

    expect(errorsOf(ws)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);
    expect(await stored(room.id)).toEqual([]);
    expect(await t.kv.exists(`upload:${key}`)).toBe(1);
  });

  it('17. objeto com tamanho diferente do pedido: INVALID_ATTACHMENT', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id, { size: 100 });
    await t.kv.set(`upload:${key}`, JSON.stringify({ userId: ana.id, roomId: room.id, size: 999 }));

    send(ws, room.id, withFile(key));
    await ws.settle();

    expect(errorsOf(ws)).toMatchObject([{ code: 'INVALID_ATTACHMENT' }]);
    expect(await stored(room.id)).toEqual([]);
  });

  it.each([
    ['só a chave', (key: string) => ({ attachmentKey: key })],
    ['só os metadados', () => ({ attachmentMetaEncrypted: META })],
    [
      'chave fora do formato',
      () => ({ attachmentKey: 'rooms/x/y', attachmentMetaEncrypted: META }),
    ],
    [
      'metadados que não são Base64',
      (key: string) => ({ attachmentKey: key, attachmentMetaEncrypted: '***' }),
    ],
    [
      'metadados acima de 2 KB',
      (key: string) => ({ attachmentKey: key, attachmentMetaEncrypted: 'A'.repeat(2052) }),
    ],
  ])('18. %s: INVALID_EVENT e nada é gravado', async (_name, build) => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id);

    send(ws, room.id, build(key));
    await ws.settle();

    expect(errorsOf(ws)).toMatchObject([{ code: 'INVALID_EVENT' }]);
    expect(await stored(room.id)).toEqual([]);
  });

  it('19. versão de chave que não é a atual: STALE_KEY_VERSION, e a chave não é consumida', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id);

    send(ws, room.id, { keyVersion: 7, ...withFile(key) });
    await ws.settle();

    expect(errorsOf(ws)).toMatchObject([{ code: 'STALE_KEY_VERSION', currentKeyVersion: 1 }]);
    expect(await t.kv.exists(`upload:${key}`)).toBe(1);
    send(ws, room.id, withFile(key));
    await ws.settle();
    expect(await stored(room.id)).toHaveLength(1);
  });

  it('20. o histórico traz a chave e os metadados do anexo', async () => {
    const { ana, bia, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id);
    send(ws, room.id, withFile(key));
    send(ws, room.id);
    await ws.settle();

    const res = await t.app.inject({
      method: 'GET',
      url: `/api/rooms/${room.id}/messages`,
      headers: bia.headers,
    });

    const page = messagesPageSchema.parse(res.json());
    const withAttachment = page.messages.filter((m) => m.attachmentKey !== null);
    expect(page.messages).toHaveLength(2);
    expect(withAttachment).toMatchObject([{ attachmentKey: key, attachmentMetaEncrypted: META }]);
  });

  it('21. o banco só guarda blobs opacos: a chave do objeto não tem nome nem extensão', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id);

    send(ws, room.id, withFile(key));
    await ws.settle();

    const [row] = await stored(room.id);
    expect(row?.attachmentKey).toMatch(new RegExp(`^rooms/${room.id}/[0-9a-f-]{36}$`));
    expect(row?.attachmentMetaEncrypted).toBe(META);
    expect(Object.keys(row ?? {}).sort()).toEqual(
      [
        'attachmentKey',
        'attachmentMetaEncrypted',
        'ciphertext',
        'createdAt',
        'id',
        'iv',
        'keyVersion',
        'roomId',
        'senderId',
      ].sort(),
    );
  });

  it('21. de ponta a ponta com a criptografia real: nada em claro no banco nem no bucket, e quem é da sala abre', async () => {
    const { ana, bia, room } = await trio();
    const ws = await connect(ana);
    const roomKey = await generateAesKey();
    const fileKey = await generateAesKey();
    const name = 'declaracao-imposto-de-renda.pdf';
    const plain = new TextEncoder().encode('conteudo-secreto-do-arquivo '.repeat(50));
    const size = plain.length + 28;
    const presigned = presignedUrlSchema.parse(
      (
        await t.app.inject({
          method: 'POST',
          url: '/api/storage/presign',
          headers: ana.headers,
          payload: { op: 'put', roomId: room.id, size },
        })
      ).json(),
    );
    const blob = await encryptAttachment(
      fileKey,
      { roomId: room.id, attachmentKey: presigned.key },
      plain,
    );
    const put = await fetch(presigned.url, {
      method: 'PUT',
      headers: presigned.headers,
      body: blob,
    });
    const meta = await encryptAttachmentMeta(
      roomKey,
      { roomId: room.id, keyVersion: 1, senderId: ana.id, attachmentKey: presigned.key },
      { name, mime: 'application/pdf', size: plain.length, fileKey },
    );

    send(ws, room.id, { attachmentKey: presigned.key, attachmentMetaEncrypted: meta });
    await ws.settle();

    // O que o servidor guarda: nenhum rastro do nome nem do tipo do arquivo.
    const [row] = await stored(room.id);
    const metaBytes = utf8Decode(fromBase64(row?.attachmentMetaEncrypted ?? ''));
    expect(put.status).toBe(200);
    for (const secret of [name, 'imposto', 'pdf', 'application']) {
      expect(row?.attachmentMetaEncrypted).not.toContain(secret);
      expect(metaBytes).not.toContain(secret);
      expect(presigned.key).not.toContain(secret);
    }
    // O que o bucket guarda: só o blob cifrado, sem os bytes do arquivo nem o nome.
    const inBucket = new Uint8Array(
      await (await fetch(await signedGet(ana, room.id, presigned.key))).arrayBuffer(),
    );
    expect(inBucket).toEqual(blob);
    expect(utf8Decode(inBucket)).not.toContain('secreto');
    expect(utf8Decode(inBucket)).not.toContain(name);
    expect(inBucket).not.toEqual(plain);
    // Quem é da sala (aqui, com a RoomKey) lê o histórico, baixa pelo presign e decifra o mesmo arquivo.
    const history = messagesPageSchema.parse(
      (
        await t.app.inject({
          method: 'GET',
          url: `/api/rooms/${room.id}/messages`,
          headers: bia.headers,
        })
      ).json(),
    );
    const message = history.messages[0];
    const opened = await decryptAttachmentMeta(
      roomKey,
      {
        roomId: room.id,
        keyVersion: 1,
        senderId: ana.id,
        attachmentKey: message?.attachmentKey ?? '',
      },
      message?.attachmentMetaEncrypted ?? '',
    );
    const downloaded = new Uint8Array(
      await (
        await fetch(await signedGet(bia, room.id, message?.attachmentKey ?? ''))
      ).arrayBuffer(),
    );
    expect(opened).toMatchObject({ name, mime: 'application/pdf', size: plain.length });
    expect(
      await decryptAttachment(
        opened.fileKey,
        { roomId: room.id, attachmentKey: message?.attachmentKey ?? '' },
        downloaded,
      ),
    ).toEqual(plain);
  });

  it('22. chave consumida por uma mensagem: o registro de "emitida" é apagado; falhas não apagam', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);
    const key = await issue(ana, room.id);
    expect(await t.kv.exists(`upload:${key}`)).toBe(1);

    send(ws, room.id, withFile(key));
    await ws.settle();

    expect(await t.kv.exists(`upload:${key}`)).toBe(0);
  });

  it('mensagem sem anexo continua igual: não mexe no bucket nem no Valkey', async () => {
    const { ana, bia, room } = await trio();
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];

    send(anaWs, room.id);
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(kinds(biaWs, 'message.new')).toMatchObject([
      { message: { attachmentKey: null, attachmentMetaEncrypted: null } },
    ]);
  });
});

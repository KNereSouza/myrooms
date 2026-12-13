import { randomUUID } from 'node:crypto';
import { presignedUrlSchema } from '@myrooms/shared-types';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { s3Env, startTestStorage, type TestStorage } from '../../support/test-storage';

/**
 * Spec `anexos.md`, linhas 1 a 13: `POST /api/storage/presign`. Postgres, Valkey e S3 (SeaweedFS)
 * reais: as URLs assinadas são usadas de verdade contra o bucket.
 */
let t: TestApp;
let s3: TestStorage;
let kit: ReturnType<typeof roomsKit>;

beforeAll(async () => {
  s3 = await startTestStorage();
  t = await startTestApp({ env: s3Env(s3) });
  kit = roomsKit(t);
});
afterAll(() => t.close());

const presign = (as: KitPerson | null, payload: unknown) =>
  t.app.inject({
    method: 'POST',
    url: '/api/storage/presign',
    ...(as ? { headers: as.headers } : {}),
    payload: payload as object,
  });
const put = (as: KitPerson | null, roomId: string, size: number) =>
  presign(as, { op: 'put', roomId, size });
const get = (as: KitPerson | null, roomId: string, key: string) =>
  presign(as, { op: 'get', roomId, key });

const bytes = (n: number) => new Uint8Array(n).map((_, i) => i % 251);
const newKey = (roomId: string) => `rooms/${roomId}/${randomUUID()}`;

/** Uma mensagem com anexo direto no banco (o envio pelo WebSocket é a fase seguinte da spec). */
const attach = async (roomId: string, senderId: string, key: string, keyVersion = 1) => {
  await t.db.insert(schema.messages).values({
    roomId,
    senderId,
    ciphertext: 'AAAA',
    iv: 'AAAAAAAAAAAAAAAA',
    keyVersion,
    attachmentKey: key,
    attachmentMetaEncrypted: 'AAAA',
  });
};

async function trio() {
  const [ana, bia, edu] = [
    await kit.person('ana'),
    await kit.person('bia'),
    await kit.person('edu'),
  ];
  const room = await kit.group(ana, [bia, edu]);
  return { ana, bia, edu, room };
}

describe('put', () => {
  it('o blob de um arquivo de exatamente 100 MiB (100 MiB + 28 bytes) é aceito', async () => {
    const { ana, room } = await trio();

    const res = await put(ana, room.id, 100 * 1024 * 1024 + 28);

    expect(res.statusCode).toBe(200);
  });

  it('1. membro: 200 com chave opaca da sala, validade de ~300 s e um PUT real que grava', async () => {
    const { ana, room } = await trio();
    const body = bytes(4096);

    const res = await put(ana, room.id, body.length);
    const out = presignedUrlSchema.parse(res.json());
    const sent = await fetch(out.url, { method: 'PUT', headers: out.headers, body });

    expect(res.statusCode).toBe(200);
    expect(out.key).toMatch(new RegExp(`^rooms/${room.id}/[0-9a-f-]{36}$`));
    const seconds = (new Date(out.expiresAt).getTime() - Date.now()) / 1000;
    expect(seconds).toBeGreaterThan(250);
    expect(seconds).toBeLessThanOrEqual(300);
    expect(sent.status).toBe(200);
    expect((await s3.storage.headObject(out.key))?.size).toBe(4096);
  });

  it('2. o PUT com outro tamanho, ou sem os headers, é recusado e nada é gravado', async () => {
    const { ana, room } = await trio();
    const out = presignedUrlSchema.parse((await put(ana, room.id, 1024)).json());

    const wrongSize = await fetch(out.url, {
      method: 'PUT',
      headers: out.headers,
      body: bytes(2048),
    });
    const noHeaders = await fetch(out.url, { method: 'PUT', body: bytes(1024) });

    expect(wrongSize.ok).toBe(false);
    expect(noHeaders.ok).toBe(false);
    expect(await s3.storage.headObject(out.key)).toBeNull();
  });

  it('3. quem não é membro e sala inexistente: 404 NOT_FOUND, igual nos dois casos (put e get)', async () => {
    const { room } = await trio();
    const stranger = await kit.person('estranha');

    const a = await put(stranger, room.id, 10);
    const b = await put(stranger, randomUUID(), 10);
    const c = await get(stranger, room.id, newKey(room.id));
    const d = await get(stranger, randomUUID(), newKey(room.id));

    for (const res of [a, b, c, d]) {
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    }
    expect(a.json()).toEqual(b.json());
    expect(a.json()).toEqual(c.json());
  });

  it.each([
    ['size zero', { op: 'put', size: 0 }],
    ['size negativo', { op: 'put', size: -5 }],
    ['size fracionário', { op: 'put', size: 1.5 }],
    [
      'blob acima de 100 MiB + 28 (arquivo de mais de 100 MiB)',
      { op: 'put', size: 100 * 1024 * 1024 + 29 },
    ],
    ['size em texto', { op: 'put', size: '10' }],
    ['sem size', { op: 'put' }],
    ['op desconhecido', { op: 'delete', size: 10 }],
    ['sem op', { size: 10 }],
    ['campo a mais', { op: 'put', size: 10, key: 'x' }],
    ['get sem key', { op: 'get' }],
    ['get com key fora do formato', { op: 'get', key: 'rooms/x/y' }],
  ])('4. corpo inválido (%s): 400 VALIDATION_ERROR', async (_name, extra) => {
    const { ana, room } = await trio();

    const res = await presign(ana, { roomId: room.id, ...extra });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('4. roomId mal formado: 400 VALIDATION_ERROR', async () => {
    const { ana } = await trio();

    const res = await presign(ana, { op: 'put', roomId: 'x', size: 10 });

    expect(res.statusCode).toBe(400);
  });

  it('5. DM cuja amizade acabou: 403 NOT_FRIENDS; com a amizade, 200', async () => {
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.dm(ana, bia);
    expect((await put(ana, room.id, 10)).statusCode).toBe(200);

    await t.db.delete(schema.friendships);
    const res = await put(ana, room.id, 10);

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FRIENDS' } });
  });

  it('6. sem sessão: 401', async () => {
    const { room } = await trio();

    expect((await put(null, room.id, 10)).statusCode).toBe(401);
    expect((await get(null, room.id, newKey(room.id))).statusCode).toBe(401);
  });

  it('7. mais de 30 pedidos por minuto por pessoa: 429 RATE_LIMITED nos excedentes', async () => {
    const { ana, bia, room } = await trio();

    const results: number[] = [];
    for (let i = 0; i < 31; i++) {
      results.push((await put(ana, room.id, 10)).statusCode);
    }

    expect(results.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(results[30]).toBe(429);
    expect((await put(bia, room.id, 10)).statusCode).toBe(200);
  });

  it('8. put concedido: o Valkey guarda quem pediu, a sala e o tamanho, com TTL de 1 h', async () => {
    const { ana, room } = await trio();

    const out = presignedUrlSchema.parse((await put(ana, room.id, 777)).json());

    const stored = JSON.parse((await t.kv.get(`upload:${out.key}`)) ?? 'null');
    expect(stored).toEqual({ userId: ana.id, roomId: room.id, size: 777 });
    const ttl = await t.kv.ttl(`upload:${out.key}`);
    expect(ttl).toBeGreaterThan(3500);
    expect(ttl).toBeLessThanOrEqual(3600);
  });
});

describe('get', () => {
  it('9. membro baixa o anexo de uma mensagem da sala: o GET real devolve os mesmos bytes', async () => {
    const { ana, bia, room } = await trio();
    const body = bytes(3000);
    const up = presignedUrlSchema.parse((await put(ana, room.id, body.length)).json());
    await fetch(up.url, { method: 'PUT', headers: up.headers, body });
    await attach(room.id, ana.id, up.key);

    const res = await get(bia, room.id, up.key);
    const out = presignedUrlSchema.parse(res.json());
    const got = await fetch(out.url, { headers: out.headers });

    expect(res.statusCode).toBe(200);
    expect(out.key).toBe(up.key);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(body);
  });

  it('10. chave que nenhuma mensagem da sala usa (upload pendente): 404, até para quem subiu', async () => {
    const { ana, room } = await trio();
    const up = presignedUrlSchema.parse((await put(ana, room.id, 10)).json());

    const res = await get(ana, room.id, up.key);

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('10. chave inventada que nem existe no bucket: 404 (nunca assina objeto arbitrário)', async () => {
    const { ana, room } = await trio();

    expect((await get(ana, room.id, newKey(room.id))).statusCode).toBe(404);
  });

  it('11. chave da sala A pedida com o roomId da sala B: 404, mesmo sendo membro das duas', async () => {
    const { ana, bia, room } = await trio();
    const other = await kit.group(ana, [bia], 'outra');
    const key = newKey(room.id);
    await attach(room.id, ana.id, key);

    expect((await get(bia, room.id, key)).statusCode).toBe(200);
    expect((await get(bia, other.id, key)).statusCode).toBe(404);
  });

  it('11. chave de outra sala com o prefixo da própria sala: 404 (a mensagem tem de ser desta sala)', async () => {
    const { ana, bia, room } = await trio();
    const other = await kit.group(ana, [bia], 'outra');
    const key = newKey(other.id);
    await attach(other.id, ana.id, key);

    expect((await get(bia, room.id, key)).statusCode).toBe(404);
  });

  it('11. defesa em profundidade: mensagem desta sala com chave do prefixo de outra sala: 404', async () => {
    const { ana, bia, room } = await trio();
    const other = await kit.group(ana, [bia], 'outra');
    const foreign = newKey(other.id);
    await attach(room.id, ana.id, foreign);

    expect((await get(bia, room.id, foreign)).statusCode).toBe(404);
  });

  it('12. quem entrou na v2 não baixa o anexo de uma mensagem da v1 (igual ao histórico)', async () => {
    const { ana, bia, room } = await trio();
    const caio = await kit.person('caio');
    await kit.befriend(ana, caio);
    const oldKey = newKey(room.id);
    await attach(room.id, ana.id, oldKey, 1);
    const members = await t.app.inject({
      method: 'PUT',
      url: `/api/rooms/${room.id}/members`,
      headers: ana.headers,
      payload: { keyVersion: 2, members: kit.env(ana, bia, caio) },
    });
    expect(members.statusCode).toBe(204);
    const newKeyV2 = newKey(room.id);
    await attach(room.id, ana.id, newKeyV2, 2);

    expect((await get(caio, room.id, oldKey)).statusCode).toBe(404);
    expect((await get(caio, room.id, newKeyV2)).statusCode).toBe(200);
    expect((await get(bia, room.id, oldKey)).statusCode).toBe(200);
  });

  it('13. quem foi removido da sala não baixa nem os anexos antigos: 404', async () => {
    const { ana, bia, edu, room } = await trio();
    const key = newKey(room.id);
    await attach(room.id, ana.id, key);
    expect((await get(edu, room.id, key)).statusCode).toBe(200);
    const removed = await t.app.inject({
      method: 'PUT',
      url: `/api/rooms/${room.id}/members`,
      headers: ana.headers,
      payload: { keyVersion: 2, members: kit.env(ana, bia) },
    });
    expect(removed.statusCode).toBe(204);

    expect((await get(edu, room.id, key)).statusCode).toBe(404);
  });

  it('o get não deixa rastro no Valkey (só o put registra)', async () => {
    const { ana, room } = await trio();
    const key = newKey(room.id);
    await attach(room.id, ana.id, key);

    await get(ana, room.id, key);

    expect(await t.kv.exists(`upload:${key}`)).toBe(0);
    expect(
      await t.db.select().from(schema.messages).where(eq(schema.messages.roomId, room.id)),
    ).toHaveLength(1);
  });
});

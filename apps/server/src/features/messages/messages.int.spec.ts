import { randomUUID } from 'node:crypto';
import type { ServerWsEvent } from '@myrooms/shared-types';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../shared/db/index';
import { type KitPerson, roomsKit } from '../../testing/rooms-kit';
import { startTestApp, type TestApp } from '../../testing/test-app';
import { openSocket, type TestSocket } from '../../testing/ws-client';

/**
 * Spec `salas-chat.md`, linhas 33 a 40 e 42: `message.send` e `message.new` pelo WebSocket real,
 * contra Postgres e Valkey reais. O servidor só guarda blobs cifrados.
 */
let t: TestApp;
let base: string;
let kit: ReturnType<typeof roomsKit>;
const IV = 'AAAAAAAAAAAAAAAA';
const CIPHER = 'c2VncmVkbyBjaWZyYWRv';

beforeAll(async () => {
  t = await startTestApp();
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

async function trio() {
  const [ana, bia, edu] = [
    await kit.person('ana'),
    await kit.person('bia'),
    await kit.person('edu'),
  ];
  const room = await kit.group(ana, [bia, edu]);
  return { ana, bia, edu, room };
}

describe('enviar', () => {
  it('33. grava e entrega a quem está na sala, inclusive a todos os aparelhos de quem enviou', async () => {
    const { ana, bia, room } = await trio();
    const [anaPhone, anaDesk, biaWs] = [await connect(ana), await connect(ana), await connect(bia)];
    const id = randomUUID();

    send(anaPhone, room.id, { id });
    await Promise.all([anaPhone.settle(), anaDesk.settle(), biaWs.settle()]);

    for (const s of [anaPhone, anaDesk, biaWs]) {
      expect(kinds(s, 'message.new')).toMatchObject([
        {
          message: {
            id,
            roomId: room.id,
            senderId: ana.id,
            keyVersion: 1,
            ciphertext: CIPHER,
            iv: IV,
          },
        },
      ]);
    }
    const [row] = await stored(room.id);
    expect(row?.id).toBe(id);
    const event = kinds(biaWs, 'message.new')[0];
    const createdAt = event?.type === 'message.new' ? event.message.createdAt : null;
    expect(createdAt).toBe(row?.createdAt.toISOString());
  });

  it('34. o mesmo id reenviado grava uma só vez e devolve o message.new só a quem enviou', async () => {
    const { ana, bia, room } = await trio();
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];
    const id = randomUUID();

    send(anaWs, room.id, { id });
    send(anaWs, room.id, { id });
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(await stored(room.id)).toHaveLength(1);
    expect(kinds(anaWs, 'message.new')).toHaveLength(2);
    expect(kinds(biaWs, 'message.new')).toHaveLength(1);
  });

  it('35. id já usado por outra pessoa ou em outra sala: INVALID_MESSAGE e nada é gravado', async () => {
    const { ana, bia, room } = await trio();
    const other = await kit.group(ana, [bia], 'outra');
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];
    const id = randomUUID();
    send(anaWs, room.id, { id });
    await anaWs.settle();

    send(biaWs, room.id, { id });
    send(anaWs, other.id, { id });
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(kinds(biaWs, 'error')).toMatchObject([{ code: 'INVALID_MESSAGE' }]);
    expect(kinds(anaWs, 'error')).toMatchObject([{ code: 'INVALID_MESSAGE' }]);
    expect(await stored(room.id)).toHaveLength(1);
    expect(await stored(other.id)).toHaveLength(0);
  });

  it('36. quem não é membro: NOT_FOUND, nada gravado nem entregue', async () => {
    const { ana, room } = await trio();
    const caio = await kit.person('caio');
    const [caioWs, anaWs] = [await connect(caio), await connect(ana)];

    send(caioWs, room.id);
    await Promise.all([caioWs.settle(), anaWs.settle()]);

    expect(kinds(caioWs, 'error')).toMatchObject([{ code: 'NOT_FOUND' }]);
    expect(kinds(anaWs, 'message.new')).toEqual([]);
    expect(await stored(room.id)).toEqual([]);
  });

  it('37. keyVersion diferente da atual: STALE_KEY_VERSION com a versão que vale', async () => {
    const { ana, room } = await trio();
    const anaWs = await connect(ana);

    send(anaWs, room.id, { keyVersion: 2 });
    await anaWs.settle();

    expect(kinds(anaWs, 'error')).toMatchObject([
      { code: 'STALE_KEY_VERSION', currentKeyVersion: 1 },
    ]);
    expect(await stored(room.id)).toEqual([]);
  });

  it('38. DM cuja amizade acabou: NOT_FRIENDS', async () => {
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.dm(ana, bia);
    const anaWs = await connect(ana);
    send(anaWs, room.id);
    await anaWs.settle();
    expect(kinds(anaWs, 'error')).toEqual([]);

    await t.db.delete(schema.friendships);
    send(anaWs, room.id);
    await anaWs.settle();

    expect(kinds(anaWs, 'error')).toMatchObject([{ code: 'NOT_FRIENDS' }]);
    expect(await stored(room.id)).toHaveLength(1);
  });

  it.each([
    ['ciphertext que não é Base64', { ciphertext: '***' }],
    ['ciphertext de mais de 16 KB', { ciphertext: 'A'.repeat(16_388) }],
    ['iv que não tem 12 bytes', { iv: 'AAAA' }],
    ['campo a mais', { extra: 1 }],
  ])('39. %s: INVALID_EVENT e nada gravado', async (_n, over) => {
    const { ana, room } = await trio();
    const anaWs = await connect(ana);

    send(anaWs, room.id, over);
    await anaWs.settle();

    expect(kinds(anaWs, 'error')).toMatchObject([{ code: 'INVALID_EVENT' }]);
    expect(await stored(room.id)).toEqual([]);
  });

  it('40. mais de 20 envios em 10 s: RATE_LIMITED nos excedentes; os 20 primeiros valem', async () => {
    const { ana, room } = await trio();
    const anaWs = await connect(ana);

    for (let i = 0; i < 23; i++) {
      send(anaWs, room.id);
    }
    await anaWs.settle();

    expect(kinds(anaWs, 'error')).toHaveLength(3);
    expect(kinds(anaWs, 'error')).toMatchObject([
      { code: 'RATE_LIMITED' },
      { code: 'RATE_LIMITED' },
      { code: 'RATE_LIMITED' },
    ]);
    expect(await stored(room.id)).toHaveLength(20);
  });

  it('42. no banco ficam só o ciphertext, o iv, a versão e os metadados de roteamento', async () => {
    const { ana, room } = await trio();
    const anaWs = await connect(ana);
    send(anaWs, room.id, { ciphertext: 'b2xhIG11bmRv' });
    await anaWs.settle();

    const columns = await t.db.execute<{ name: string }>(
      // biome-ignore lint/style/useNamingConvention: coluna do catálogo do Postgres
      (await import('drizzle-orm'))
        .sql`select column_name as name from information_schema.columns where table_name = 'messages'`,
    );

    expect(columns.rows.map((c) => c.name).sort()).toEqual(
      [
        'attachment_key',
        'attachment_meta_encrypted',
        'ciphertext',
        'created_at',
        'id',
        'iv',
        'key_version',
        'room_id',
        'sender_id',
      ].sort(),
    );
    const [row] = await t.db
      .select()
      .from(schema.messages)
      .where(and(eq(schema.messages.roomId, room.id)));
    expect(JSON.stringify(row)).not.toContain('ola mundo');
  });
});

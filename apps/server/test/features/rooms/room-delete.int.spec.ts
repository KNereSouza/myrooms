import { randomUUID } from 'node:crypto';
import type { ServerWsEvent } from '@myrooms/shared-types';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { openSocket } from '../../support/ws-client';

/**
 * Spec `salas-chat.md`, linhas 32a a 32g: `DELETE /api/rooms/:id` exclui o grupo para todos.
 * Postgres, Valkey e WebSocket reais.
 */
let t: TestApp;
let base: string;
let kit: ReturnType<typeof roomsKit>;

beforeAll(async () => {
  t = await startTestApp();
  base = await t.listen();
  kit = roomsKit(t);
});
afterAll(() => t.close());

const del = (as: KitPerson | null, id: string) =>
  t.app.inject({
    method: 'DELETE',
    url: `/api/rooms/${id}`,
    ...(as ? { headers: as.headers } : {}),
  });

const count = async (
  table: 'rooms' | 'roomMembers' | 'roomKeyEnvelopes' | 'messages',
  id: string,
) => {
  const t2 = schema[table];
  const column = 'roomId' in t2 ? t2.roomId : t2.id;
  return (await t.db.select().from(t2).where(eq(column, id))).length;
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

describe('excluir grupo', () => {
  it('32a. o admin exclui: sala, membros, envelopes e mensagens somem do banco', async () => {
    const { ana, bia, room } = await trio();
    await t.db.insert(schema.messages).values({
      id: randomUUID(),
      roomId: room.id,
      senderId: bia.id,
      ciphertext: 'c2VncmVkbw==',
      iv: 'AAAAAAAAAAAAAAAA',
      keyVersion: 1,
    });

    const res = await del(ana, room.id);

    expect(res.statusCode).toBe(204);
    expect(await count('rooms', room.id)).toBe(0);
    expect(await count('roomMembers', room.id)).toBe(0);
    expect(await count('roomKeyEnvelopes', room.id)).toBe(0);
    expect(await count('messages', room.id)).toBe(0);
  });

  it('32b. quem é membro mas não o admin: 403 NOT_OWNER e nada muda', async () => {
    const { bia, room } = await trio();

    const res = await del(bia, room.id);

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_OWNER' } });
    expect(await count('rooms', room.id)).toBe(1);
    expect(await count('roomMembers', room.id)).toBe(3);
  });

  it('32c. quem não é membro, ou id mal formado: 404, igual nos dois casos', async () => {
    const { room } = await trio();
    const stranger = await kit.person('estranha');

    const notMember = await del(stranger, room.id);
    const malformed = await del(stranger, 'não-é-uuid');

    expect(notMember.statusCode).toBe(404);
    expect(malformed.statusCode).toBe(404);
    expect(notMember.json()).toEqual(malformed.json());
    expect(await count('rooms', room.id)).toBe(1);
  });

  it('32d. DM não se exclui: 400 NOT_A_GROUP', async () => {
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.dm(ana, bia);

    const res = await del(ana, room.id);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_A_GROUP' } });
    expect(await count('rooms', room.id)).toBe(1);
  });

  it('32g. sem sessão: 401', async () => {
    const { room } = await trio();

    expect((await del(null, room.id)).statusCode).toBe(401);
    expect(await count('rooms', room.id)).toBe(1);
  });
});

describe('depois de excluir', () => {
  it('32e. todos os membros conectados (inclusive outro aparelho do admin) recebem room.removed', async () => {
    const { ana, bia, edu, room } = await trio();
    const sockets = await Promise.all([ana, bia, edu].map((p) => openSocket(base, p.headers)));

    await del(ana, room.id);
    await Promise.all(sockets.map((s) => s.settle()));

    for (const s of sockets) {
      const removed = s.events.filter((e: ServerWsEvent) => e.type === 'room.removed');
      expect(removed).toEqual([{ type: 'room.removed', roomId: room.id }]);
    }
    await Promise.all(sockets.map((s) => s.close()));
  });

  it('32f. a sala some: abrir, listar mensagens e enviar dão 404 / erro; some da lista', async () => {
    const { ana, bia, room } = await trio();
    const ws = await openSocket(base, bia.headers);
    await del(ana, room.id);

    const open = await t.app.inject({
      method: 'GET',
      url: `/api/rooms/${room.id}`,
      headers: bia.headers,
    });
    const history = await t.app.inject({
      method: 'GET',
      url: `/api/rooms/${room.id}/messages`,
      headers: bia.headers,
    });
    const list = await t.app.inject({ method: 'GET', url: '/api/rooms', headers: bia.headers });
    ws.send({
      type: 'message.send',
      id: randomUUID(),
      roomId: room.id,
      keyVersion: 1,
      ciphertext: 'c2VncmVkbw==',
      iv: 'AAAAAAAAAAAAAAAA',
    });
    await ws.settle();

    expect(open.statusCode).toBe(404);
    expect(history.statusCode).toBe(404);
    expect((list.json() as Array<{ id: string }>).map((r) => r.id)).not.toContain(room.id);
    expect(ws.events.some((e) => e.type === 'error')).toBe(true);
    expect(await count('messages', room.id)).toBe(0);
    await ws.close();
  });
});

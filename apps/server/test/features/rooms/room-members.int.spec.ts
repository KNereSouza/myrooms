import type { ServerWsEvent } from '@myrooms/shared-types';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { ENV, type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { openSocket } from '../../support/ws-client';

/**
 * Spec `salas-chat.md`, linhas 21 a 32: `PUT /api/rooms/:id/members` troca a lista de membros e a
 * chave da sala de uma vez (rotação). Postgres, Valkey e WebSocket reais.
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

const put = (as: KitPerson, roomId: string, payload: unknown) =>
  t.app.inject({
    method: 'PUT',
    url: `/api/rooms/${roomId}/members`,
    headers: as.headers,
    payload: payload as object,
  });

const change = (as: KitPerson, roomId: string, keyVersion: number, who: KitPerson[]) =>
  put(as, roomId, { keyVersion, members: kit.env(...who) });

const envelopesOf = async (roomId: string, userId: string) =>
  (
    await t.db
      .select()
      .from(schema.roomKeyEnvelopes)
      .where(
        and(eq(schema.roomKeyEnvelopes.roomId, roomId), eq(schema.roomKeyEnvelopes.userId, userId)),
      )
  )
    .map((e) => e.keyVersion)
    .sort();

const membersOf = async (roomId: string) =>
  (await t.db.select().from(schema.roomMembers).where(eq(schema.roomMembers.roomId, roomId)))
    .map((m) => m.userId)
    .sort();

const versionOf = async (roomId: string) =>
  (await t.db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)))[0]?.keyVersion;

describe('adicionar', () => {
  it('21. o admin adiciona um amigo: sala na v2; ele tem só a v2, as demais v1 e v2', async () => {
    const [ana, bia, edu, caio] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
      await kit.person('caio'),
    ];
    const room = await kit.group(ana, [bia, edu]);
    await kit.befriend(ana, caio);

    const res = await change(ana, room.id, 2, [ana, bia, edu, caio]);

    expect(res.statusCode).toBe(204);
    expect(await versionOf(room.id)).toBe(2);
    expect(await membersOf(room.id)).toEqual([ana.id, bia.id, edu.id, caio.id].sort());
    expect(await envelopesOf(room.id, caio.id)).toEqual([2]);
    expect(await envelopesOf(room.id, bia.id)).toEqual([1, 2]);
    expect(await envelopesOf(room.id, ana.id)).toEqual([1, 2]);
  });

  it('27. a pessoa nova não é amiga do admin: 403 NOT_FRIENDS e nada muda', async () => {
    const [ana, bia, edu, caio] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
      await kit.person('caio'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const res = await change(ana, room.id, 2, [ana, bia, edu, caio]);

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FRIENDS' } });
    expect(await versionOf(room.id)).toBe(1);
    expect(await membersOf(room.id)).toEqual([ana.id, bia.id, edu.id].sort());
  });

  it('28. a pessoa nova ainda não criou o cofre: 409 MEMBER_KEYS_NOT_SET', async () => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const caio = await kit.person('caio', { keys: false });
    const room = await kit.group(ana, [bia, edu]);
    await kit.befriend(ana, caio);

    const res = await change(ana, room.id, 2, [ana, bia, edu, caio]);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'MEMBER_KEYS_NOT_SET' } });
  });
});

describe('remover', () => {
  it('22. o admin remove alguém: ele perde o acesso e os envelopes; as demais ganham a v2', async () => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const res = await change(ana, room.id, 2, [ana, bia]);

    expect(res.statusCode).toBe(204);
    expect(await membersOf(room.id)).toEqual([ana.id, bia.id].sort());
    expect(await envelopesOf(room.id, edu.id)).toEqual([]);
    expect(await envelopesOf(room.id, bia.id)).toEqual([1, 2]);
    expect(await versionOf(room.id)).toBe(2);
  });

  it('32. quem foi removido não abre a sala, não a vê na lista e recebe 404', async () => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const room = await kit.group(ana, [bia, edu]);
    await change(ana, room.id, 2, [ana, bia]);

    const open = await t.app.inject({
      method: 'GET',
      url: `/api/rooms/${room.id}`,
      headers: edu.headers,
    });
    const list = await t.app.inject({ method: 'GET', url: '/api/rooms', headers: edu.headers });

    expect(open.statusCode).toBe(404);
    expect(list.json()).toEqual([]);
  });
});

describe('quem pode e quando', () => {
  it('23. quem não é admin: 403 NOT_OWNER; quem nem é membro: 404', async () => {
    const [ana, bia, edu, caio] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
      await kit.person('caio'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const member = await change(bia, room.id, 2, [ana, bia]);
    const stranger = await change(caio, room.id, 2, [ana, bia, caio]);

    expect(member.statusCode).toBe(403);
    expect(member.json()).toMatchObject({ error: { code: 'NOT_OWNER' } });
    expect(stranger.statusCode).toBe(404);
    expect(await versionOf(room.id)).toBe(1);
  });

  it.each([
    ['sem avançar (mesma versão)', 1],
    ['pulando uma versão', 3],
  ])(
    '24. keyVersion %s: 409 KEY_VERSION_CONFLICT com a versão atual, e nada muda',
    async (_n, version) => {
      const [ana, bia, edu] = [
        await kit.person('ana'),
        await kit.person('bia'),
        await kit.person('edu'),
      ];
      const room = await kit.group(ana, [bia, edu]);

      const res = await change(ana, room.id, version, [ana, bia]);

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({
        error: { code: 'KEY_VERSION_CONFLICT', details: { currentKeyVersion: 1 } },
      });
      expect(await membersOf(room.id)).toHaveLength(3);
    },
  );

  it('24b. duas trocas simultâneas para a mesma versão: só uma vale', async () => {
    const [ana, bia, edu, caio] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
      await kit.person('caio'),
    ];
    const room = await kit.group(ana, [bia, edu, caio]);

    const [a, b] = await Promise.all([
      change(ana, room.id, 2, [ana, bia, edu]),
      change(ana, room.id, 2, [ana, bia, caio]),
    ]);

    expect([a.statusCode, b.statusCode].sort()).toEqual([204, 409]);
    expect(await versionOf(room.id)).toBe(2);
    expect(await membersOf(room.id)).toHaveLength(3);
  });

  it.each([
    ['membro repetido', (r: KitPerson[]) => [...kit.env(...r), ...kit.env(r[0] as KitPerson)]],
    ['só uma pessoa', (r: KitPerson[]) => kit.env(r[0] as KitPerson)],
  ])('25. lista com %s: 400 VALIDATION_ERROR', async (_n, build) => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const res = await put(ana, room.id, { keyVersion: 2, members: build([ana, bia]) });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('26. o admin some da lista: 400 INVALID_MEMBERS', async () => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const res = await change(ana, room.id, 2, [bia, edu]);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'INVALID_MEMBERS' } });
  });

  it('29. DM: 400 NOT_A_GROUP', async () => {
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.dm(ana, bia);

    const res = await change(ana, room.id, 2, [ana, bia]);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_A_GROUP' } });
  });

  it('30. lista igual à atual (ninguém entra nem sai): 400 INVALID_MEMBERS', async () => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const res = await change(ana, room.id, 2, [edu, bia, ana]);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'INVALID_MEMBERS' } });
    expect(await versionOf(room.id)).toBe(1);
  });

  it('envelope fora do formato: 400 INVALID_ENVELOPE', async () => {
    const [ana, bia, edu] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
    ];
    const room = await kit.group(ana, [bia, edu]);

    const res = await put(ana, room.id, {
      keyVersion: 2,
      members: [
        { userId: ana.id, encryptedRoomKey: ENV },
        { userId: bia.id, encryptedRoomKey: 'AAAA' },
      ],
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'INVALID_ENVELOPE' } });
  });

  it('sem sessão: 401; id de sala inválido: 404', async () => {
    const ana = await kit.person('ana');

    expect(
      (await t.app.inject({ method: 'PUT', url: `/api/rooms/x/members`, payload: {} })).statusCode,
    ).toBe(401);
    expect((await change(ana, 'não-é-uuid', 2, [ana])).statusCode).toBe(404);
  });
});

describe('eventos', () => {
  it('31. quem entrou recebe room.created, quem ficou room.updated e quem saiu room.removed', async () => {
    const [ana, bia, edu, caio] = [
      await kit.person('ana'),
      await kit.person('bia'),
      await kit.person('edu'),
      await kit.person('caio'),
    ];
    const room = await kit.group(ana, [bia, edu]);
    await kit.befriend(ana, caio);
    const sockets = await Promise.all([bia, edu, caio].map((p) => openSocket(base, p.headers)));
    const [biaWs, eduWs, caioWs] = sockets as [
      (typeof sockets)[number],
      (typeof sockets)[number],
      (typeof sockets)[number],
    ];

    await change(ana, room.id, 2, [ana, bia, caio]);
    await Promise.all(sockets.map((s) => s.settle()));

    const types = (events: ServerWsEvent[]) =>
      events.filter((e) => e.type.startsWith('room.')).map((e) => e.type);
    expect(types(biaWs.events)).toEqual(['room.updated']);
    expect(types(eduWs.events)).toEqual(['room.removed']);
    expect(types(caioWs.events)).toEqual(['room.created']);
    expect(caioWs.events).toMatchObject([{ room: { id: room.id, keyVersion: 2 } }]);
    await Promise.all(sockets.map((s) => s.close()));
  });
});

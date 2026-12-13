import {
  type RoomDetail,
  roomDetailSchema,
  roomListSchema,
  type ServerWsEvent,
} from '@myrooms/shared-types';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';
import { openSocket } from '../../support/ws-client';

/**
 * Spec `salas-chat.md`, linhas 1 a 20: criar, listar e abrir salas contra Postgres, Valkey e
 * WebSocket reais. Os envelopes são opacos para o servidor (só formato e tamanho): aqui são texto
 * qualquer de 126 bytes em Base64.
 */
let t: TestApp;
let base: string;
const ENV = 'A'.repeat(168);

beforeAll(async () => {
  t = await startTestApp();
  base = await t.listen();
});
afterAll(() => t.close());

let counter = 0;
/** Usuário novo (cada teste usa gente própria: nada vaza entre testes). */
async function person(name: string, opts: { keys?: boolean } = {}) {
  counter++;
  const user = {
    id: `u${counter}-${name}`,
    email: `${name}${counter}@example.com`,
    role: 'user',
  } as const;
  await t.seedUser(user);
  if (opts.keys !== false) {
    await t.db.update(schema.users).set({ publicKey: 'BBBB' }).where(eq(schema.users.id, user.id));
  }
  return { ...user, headers: t.as(user) };
}
type Person = Awaited<ReturnType<typeof person>>;

const befriend = (a: Person, b: Person, status: 'accepted' | 'blocked' | 'pending' = 'accepted') =>
  t.db.insert(schema.friendships).values({ requesterId: a.id, addresseeId: b.id, status });

const env = (...who: Person[]) => who.map((p) => ({ userId: p.id, encryptedRoomKey: ENV }));
const post = (as: Person, payload: unknown) =>
  t.app.inject({
    method: 'POST',
    url: '/api/rooms',
    headers: as.headers,
    payload: payload as object,
  });
const dm = (as: Person, other: Person) => post(as, { type: 'dm', members: env(as, other) });
const roomCount = async () => (await t.db.select().from(schema.rooms)).length;

describe('criar DM', () => {
  it('1. amigas criam a DM: 201, as duas são membras e cada uma tem o envelope v1', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);

    const res = await dm(ana, bia);

    expect(res.statusCode).toBe(201);
    const room = roomDetailSchema.parse(res.json());
    expect(room).toMatchObject({ type: 'dm', name: null, keyVersion: 1, ownerId: ana.id });
    expect(room.members.map((m) => m.id).sort()).toEqual([ana.id, bia.id].sort());
    expect(room.keys).toEqual([{ keyVersion: 1, encryptedRoomKey: ENV }]);
    const envelopes = await t.db
      .select()
      .from(schema.roomKeyEnvelopes)
      .where(eq(schema.roomKeyEnvelopes.roomId, room.id));
    expect(envelopes.map((e) => e.userId).sort()).toEqual([ana.id, bia.id].sort());
  });

  it('2. pedir a DM de novo (por qualquer das duas) devolve a existente, sem envelope novo', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);
    const first = roomDetailSchema.parse((await dm(ana, bia)).json());

    const again = await dm(bia, ana);

    expect(again.statusCode).toBe(200);
    expect(roomDetailSchema.parse(again.json()).id).toBe(first.id);
    const envelopes = await t.db
      .select()
      .from(schema.roomKeyEnvelopes)
      .where(eq(schema.roomKeyEnvelopes.roomId, first.id));
    expect(envelopes).toHaveLength(2);
  });

  it('3. dois pedidos simultâneos: um 201, um 200, uma sala só', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);

    const [a, b] = await Promise.all([dm(ana, bia), dm(bia, ana)]);

    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 201]);
    expect((a.json() as RoomDetail).id).toBe((b.json() as RoomDetail).id);
    const rooms = await t.db
      .select()
      .from(schema.roomMembers)
      .where(eq(schema.roomMembers.userId, ana.id));
    expect(rooms).toHaveLength(1);
  });

  it('4. quem não é amigo (nem pedido pendente): 403 NOT_FRIENDS e nada é criado', async () => {
    const [ana, caio, edu] = [await person('ana'), await person('caio'), await person('edu')];
    await befriend(ana, edu, 'pending');
    const before = await roomCount();

    for (const other of [caio, edu]) {
      const res = await dm(ana, other);
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ error: { code: 'NOT_FRIENDS' } });
    }

    expect(await roomCount()).toBe(before);
  });

  it('5. bloqueio, em qualquer direção: 403 NOT_FRIENDS', async () => {
    const [ana, dani, edu] = [await person('ana'), await person('dani'), await person('edu')];
    await befriend(ana, dani, 'blocked');
    await befriend(edu, ana, 'blocked');

    expect((await dm(ana, dani)).statusCode).toBe(403);
    expect((await dm(ana, edu)).statusCode).toBe(403);
  });
});

describe('criar grupo', () => {
  it('6. amiga de duas pessoas cria o grupo: 201, admin e três membros', async () => {
    const [ana, bia, edu] = [await person('ana'), await person('bia'), await person('edu')];
    await befriend(ana, bia);
    await befriend(edu, ana);

    const res = await post(ana, { type: 'group', name: 'casa', members: env(ana, bia, edu) });

    expect(res.statusCode).toBe(201);
    const room = roomDetailSchema.parse(res.json());
    expect(room).toMatchObject({ type: 'group', name: 'casa', ownerId: ana.id, keyVersion: 1 });
    expect(room.members).toHaveLength(3);
  });

  it('7. um convidado que não é amigo de quem cria: 403 NOT_FRIENDS e nada é criado', async () => {
    const [ana, bia, caio] = [await person('ana'), await person('bia'), await person('caio')];
    await befriend(ana, bia);
    const before = await roomCount();

    const res = await post(ana, { type: 'group', name: 'casa', members: env(ana, bia, caio) });

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FRIENDS' } });
    expect(await roomCount()).toBe(before);
  });

  it('8. a lista de envelopes sem quem cria: 400 INVALID_MEMBERS', async () => {
    const [ana, bia, edu] = [await person('ana'), await person('bia'), await person('edu')];
    await befriend(ana, bia);
    await befriend(ana, edu);

    const res = await post(ana, { type: 'group', name: 'casa', members: env(bia, edu) });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'INVALID_MEMBERS' } });
  });

  it.each([
    [
      'DM com 3 membros',
      (a: Person, b: Person, c: Person) => ({ type: 'dm', members: env(a, b, c) }),
    ],
    [
      'grupo sem nome',
      (a: Person, b: Person, c: Person) => ({ type: 'group', members: env(a, b, c) }),
    ],
    [
      'membro repetido',
      (a: Person, b: Person) => ({ type: 'group', name: 'x', members: env(a, b, b) }),
    ],
    [
      'campo a mais',
      (a: Person, b: Person) => ({ type: 'group', name: 'x', members: env(a, b), ownerId: 'x' }),
    ],
  ])('9. %s: 400 VALIDATION_ERROR', async (_name, body) => {
    const [ana, bia, edu] = [await person('ana'), await person('bia'), await person('edu')];
    await befriend(ana, bia);
    await befriend(ana, edu);

    const res = await post(ana, body(ana, bia, edu));

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('10. um convidado ainda sem cofre: 409 MEMBER_KEYS_NOT_SET e nada é criado', async () => {
    const [ana, bia] = [await person('ana'), await person('bia', { keys: false })];
    await befriend(ana, bia);
    const before = await roomCount();

    const res = await dm(ana, bia);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'MEMBER_KEYS_NOT_SET' } });
    expect(await roomCount()).toBe(before);
  });

  it('11. envelope fora do formato (não tem 126 bytes): 400 INVALID_ENVELOPE', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);
    const members = [
      { userId: ana.id, encryptedRoomKey: ENV },
      { userId: bia.id, encryptedRoomKey: 'AAAA' },
    ];

    const res = await post(ana, { type: 'dm', members });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'INVALID_ENVELOPE' } });
  });

  it('12. sem sessão: 401; banido: 403', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);

    expect(
      (await t.app.inject({ method: 'POST', url: '/api/rooms', payload: {} })).statusCode,
    ).toBe(401);
    const banned = { ...ana, headers: t.as({ ...ana, banned: true }) };
    expect((await dm(banned, bia)).statusCode).toBe(403);
  });

  it('13. a 11ª criação em um minuto responde 429', async () => {
    const ana = await person('ana');
    const friends = await Promise.all(Array.from({ length: 11 }, (_, i) => person(`f${i}`)));
    await Promise.all(friends.map((f) => befriend(ana, f)));

    const statuses: number[] = [];
    for (const f of friends) {
      statuses.push((await dm(ana, f)).statusCode);
    }

    expect(statuses.slice(0, 10).every((s) => s === 201)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('14. os outros membros conectados recebem room.created; quem criou não', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);
    const [anaWs, biaWs] = await Promise.all([
      openSocket(base, ana.headers),
      openSocket(base, bia.headers),
    ]);

    const res = await dm(ana, bia);
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    const created = (events: ServerWsEvent[]) => events.filter((e) => e.type === 'room.created');
    expect(created(biaWs.events)).toMatchObject([
      { type: 'room.created', room: { id: (res.json() as RoomDetail).id, type: 'dm' } },
    ]);
    expect(created(anaWs.events)).toEqual([]);
    await Promise.all([anaWs.close(), biaWs.close()]);
  });
});

describe('listar e abrir', () => {
  const list = (as: Person) =>
    t.app.inject({ method: 'GET', url: '/api/rooms', headers: as.headers });
  const open = (as: Person, id: string) =>
    t.app.inject({ method: 'GET', url: `/api/rooms/${id}`, headers: as.headers });

  it('15. lista só as salas da pessoa, da mais recente para a mais antiga', async () => {
    const ana = await person('ana');
    const bia = await person('bia');
    const edu = await person('edu');
    const caio = await person('caio');
    await Promise.all([befriend(ana, bia), befriend(ana, edu), befriend(bia, caio)]);
    const first = roomDetailSchema.parse((await dm(ana, bia)).json());
    const second = roomDetailSchema.parse((await dm(ana, edu)).json());
    await dm(bia, caio);
    // A mais nova primeiro: dá à primeira uma mensagem mais recente que a criação da segunda.
    await t.db.insert(schema.messages).values({
      roomId: first.id,
      senderId: bia.id,
      keyVersion: 1,
      ciphertext: 'AAAA',
      iv: 'AAAAAAAAAAAAAAAA',
    });

    const rooms = roomListSchema.parse((await list(ana)).json());

    expect(rooms.map((r) => r.id)).toEqual([first.id, second.id]);
    expect((await list(caio)).json()).toHaveLength(1);
  });

  it('16 e 17. cada sala traz membros, versão, não lidas e última mensagem; DM sem nome; nenhum envelope', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);
    await dm(ana, bia);

    const res = await list(ana);

    const [room] = roomListSchema.parse(res.json());
    expect(room).toMatchObject({
      name: null,
      type: 'dm',
      keyVersion: 1,
      unreadCount: 0,
      lastMessageAt: null,
    });
    expect(room?.members.map((m) => m.id).sort()).toEqual([ana.id, bia.id].sort());
    expect(res.body).not.toContain(ENV);
    expect(res.body).not.toContain('encryptedRoomKey');
    expect(res.body).not.toContain('publicKey');
  });

  it('18. a membra abre a sala: membros com chave pública e os envelopes dela', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    await befriend(ana, bia);
    const created = roomDetailSchema.parse((await dm(ana, bia)).json());

    const res = await open(bia, created.id);

    expect(res.statusCode).toBe(200);
    const detail = roomDetailSchema.parse(res.json());
    expect(detail.members.map((m) => m.publicKey)).toEqual(['BBBB', 'BBBB']);
    expect(detail.keys).toEqual([{ keyVersion: 1, encryptedRoomKey: ENV }]);
  });

  it('19. quem não é membro, sala inexistente e id inválido: o mesmo 404', async () => {
    const [ana, bia, caio] = [await person('ana'), await person('bia'), await person('caio')];
    await befriend(ana, bia);
    const created = roomDetailSchema.parse((await dm(ana, bia)).json());

    const bodies = await Promise.all(
      [created.id, '3b241101-e2bb-4255-8caf-4136c566a962', 'não-é-uuid'].map(async (id) => {
        const res = await open(caio, id);
        expect(res.statusCode).toBe(404);
        return res.json();
      }),
    );

    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[1]).toEqual(bodies[2]);
    expect(bodies[0]).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('20. quem entrou na versão 2 de uma sala na 3 recebe só as versões 2 e 3', async () => {
    const [ana, bia] = [await person('ana'), await person('bia')];
    const [room] = await t.db
      .insert(schema.rooms)
      .values({ type: 'group', name: 'casa', ownerId: ana.id, keyVersion: 3 })
      .returning();
    const roomId = room?.id ?? '';
    await t.db.insert(schema.roomMembers).values([
      { roomId, userId: ana.id },
      { roomId, userId: bia.id },
    ]);
    await t.db
      .insert(schema.roomKeyEnvelopes)
      .values(
        [1, 2, 3].map((v) => ({ roomId, userId: ana.id, keyVersion: v, encryptedRoomKey: ENV })),
      );
    await t.db
      .insert(schema.roomKeyEnvelopes)
      .values(
        [2, 3].map((v) => ({ roomId, userId: bia.id, keyVersion: v, encryptedRoomKey: ENV })),
      );

    const detail = roomDetailSchema.parse((await open(bia, roomId)).json());

    expect(detail.keys.map((k) => k.keyVersion)).toEqual([2, 3]);
    const mine = await t.db
      .select()
      .from(schema.roomKeyEnvelopes)
      .where(
        and(eq(schema.roomKeyEnvelopes.roomId, roomId), eq(schema.roomKeyEnvelopes.userId, bia.id)),
      );
    expect(mine).toHaveLength(2);
  });
});

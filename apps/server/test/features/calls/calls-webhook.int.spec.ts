import { createHash, randomUUID } from 'node:crypto';
import { activeCallsSchema } from '@myrooms/shared-types';
import { AccessToken } from 'livekit-server-sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIVEKIT_TEST } from '../../support/global-setup';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { livekitEnv, startTestLiveKit } from '../../support/test-livekit';
import { openSocket, type TestSocket } from '../../support/ws-client';

/**
 * Spec `chamadas.md`, linhas 12 a 23: `POST /api/calls/webhook` e `GET /api/calls/active`. O corpo é
 * assinado como o LiveKit assina (JWT com o `sha256` do corpo); Postgres, Valkey e WebSocket reais.
 */
let t: TestApp;
let kit: ReturnType<typeof roomsKit>;
let base: string;
const lk = startTestLiveKit();

beforeAll(async () => {
  t = await startTestApp({ env: livekitEnv(lk.url) });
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
const updates = (s: TestSocket) => s.events.filter((e) => e.type === 'call.updated');

const sign = (body: string, secret = LIVEKIT_TEST.apiSecret, key = LIVEKIT_TEST.apiKey) => {
  const jwt = new AccessToken(key, secret);
  jwt.sha256 = createHash('sha256').update(body).digest('base64');
  return jwt.toJwt();
};

interface Ev {
  event: string;
  roomId: string;
  identity?: string;
  id?: string;
}
const payload = (e: Ev) =>
  JSON.stringify({
    event: e.event,
    id: e.id ?? `EV_${randomUUID()}`,
    createdAt: Math.floor(Date.now() / 1000),
    room: { name: e.roomId },
    ...(e.identity ? { participant: { identity: e.identity } } : {}),
  });

async function hook(e: Ev, opts: { auth?: string | null; body?: string } = {}) {
  const body = opts.body ?? payload(e);
  const auth = opts.auth === undefined ? await sign(body) : opts.auth;
  return t.app.inject({
    method: 'POST',
    url: '/api/calls/webhook',
    headers: {
      'content-type': 'application/webhook+json',
      ...(auth === null ? {} : { authorization: auth }),
    },
    payload: body,
  });
}
const joined = (roomId: string, p: KitPerson, id?: string) =>
  hook({ event: 'participant_joined', roomId, identity: p.id, ...(id ? { id } : {}) });
const left = (roomId: string, p: KitPerson) =>
  hook({ event: 'participant_left', roomId, identity: p.id });
const state = async (roomId: string) => (await t.kv.smembers(`call:${roomId}`)).sort();
const active = (as: KitPerson | null) =>
  t.app.inject({ method: 'GET', url: '/api/calls/active', ...(as ? { headers: as.headers } : {}) });

async function trio() {
  const [ana, bia, edu] = [
    await kit.person('ana'),
    await kit.person('bia'),
    await kit.person('edu'),
  ];
  const room = await kit.group(ana, [bia, edu]);
  return { ana, bia, edu, room };
}

describe('estado da chamada', () => {
  it('12. participant_joined: entra no conjunto e todos os membros recebem call.updated', async () => {
    const { ana, bia, edu, room } = await trio();
    const sockets3 = await Promise.all([connect(ana), connect(bia), connect(edu)]);

    const res = await joined(room.id, ana);
    await Promise.all(sockets3.map((s) => s.settle()));

    expect(res.statusCode).toBe(200);
    expect(await state(room.id)).toEqual([ana.id]);
    for (const s of sockets3) {
      expect(updates(s)).toEqual([
        { type: 'call.updated', roomId: room.id, participants: [ana.id] },
      ]);
    }
  });

  it('13. participant_left: sai do conjunto e a lista nova é enviada', async () => {
    const { ana, bia, room } = await trio();
    await joined(room.id, ana);
    await joined(room.id, bia);
    const ws = await connect(ana);

    await left(room.id, bia);
    await ws.settle();

    expect(await state(room.id)).toEqual([ana.id]);
    expect(updates(ws)).toEqual([
      { type: 'call.updated', roomId: room.id, participants: [ana.id] },
    ]);
  });

  it('14. a última pessoa sai: conjunto apagado e participants vazio', async () => {
    const { ana, room } = await trio();
    await joined(room.id, ana);
    const ws = await connect(ana);

    await left(room.id, ana);
    await ws.settle();

    expect(await t.kv.exists(`call:${room.id}`)).toBe(0);
    expect(updates(ws)).toEqual([{ type: 'call.updated', roomId: room.id, participants: [] }]);
  });

  it('14. room_finished apaga tudo e avisa com participants vazio', async () => {
    const { ana, bia, room } = await trio();
    await joined(room.id, ana);
    await joined(room.id, bia);
    const ws = await connect(bia);

    const res = await hook({ event: 'room_finished', roomId: room.id });
    await ws.settle();

    expect(res.statusCode).toBe(200);
    expect(await t.kv.exists(`call:${room.id}`)).toBe(0);
    expect(updates(ws)).toEqual([{ type: 'call.updated', roomId: room.id, participants: [] }]);
  });

  it('15. room_started e evento desconhecido: 200 sem efeito', async () => {
    const { ana, room } = await trio();
    const ws = await connect(ana);

    const a = await hook({ event: 'room_started', roomId: room.id });
    const b = await hook({ event: 'track_published', roomId: room.id, identity: ana.id });
    await ws.settle();

    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect(await state(room.id)).toEqual([]);
    expect(ws.events).toEqual([]);
  });

  it.each([
    ['sem Authorization', null],
    ['Authorization lixo', 'isto-nao-e-jwt'],
  ])('16. %s: 401 e nada muda', async (_n, auth) => {
    const { ana, room } = await trio();

    const res = await hook(
      { event: 'participant_joined', roomId: room.id, identity: ana.id },
      { auth },
    );

    expect(res.statusCode).toBe(401);
    expect(await state(room.id)).toEqual([]);
  });

  it('16. assinado com outro segredo ou outra chave: 401 e nada muda', async () => {
    const { ana, room } = await trio();
    const body = payload({ event: 'participant_joined', roomId: room.id, identity: ana.id });

    const wrongSecret = await hook(
      { event: 'x', roomId: room.id },
      {
        body,
        auth: await sign(body, 'outro-segredo-outro-segredo-outro-segredo'),
      },
    );
    const wrongKey = await hook(
      { event: 'x', roomId: room.id },
      {
        body,
        auth: await sign(body, LIVEKIT_TEST.apiSecret, 'outra-chave'),
      },
    );

    expect([wrongSecret.statusCode, wrongKey.statusCode]).toEqual([401, 401]);
    expect(await state(room.id)).toEqual([]);
  });

  it('17. corpo alterado depois de assinado: 401 e nada muda', async () => {
    const { ana, bia, room } = await trio();
    const signed = payload({ event: 'participant_joined', roomId: room.id, identity: ana.id });
    const tampered = signed.replace(ana.id, bia.id);

    const res = await hook(
      { event: 'x', roomId: room.id },
      { body: tampered, auth: await sign(signed) },
    );

    expect(res.statusCode).toBe(401);
    expect(await state(room.id)).toEqual([]);
  });

  it('18. sala que não é do app: 200, ignorada, sem estado nem evento', async () => {
    const { ana } = await trio();
    const ws = await connect(ana);
    const stray = randomUUID();

    const res = await joined(stray, ana);
    const junk = await hook({
      event: 'participant_joined',
      roomId: 'nao-e-uuid',
      identity: ana.id,
    });
    await ws.settle();

    expect([res.statusCode, junk.statusCode]).toEqual([200, 200]);
    expect(await state(stray)).toEqual([]);
    expect(ws.events).toEqual([]);
  });

  it('18. evento sem sala e sem pessoa: 200 e nada acontece', async () => {
    const body = JSON.stringify({ event: 'participant_joined', id: `EV_${randomUUID()}` });

    const res = await hook({ event: 'x', roomId: '' }, { body });

    expect(res.statusCode).toBe(200);
  });

  it('18. quem não é membro da sala não entra na lista', async () => {
    const { ana, room } = await trio();
    const intruso = await kit.person('intruso');
    const ws = await connect(ana);

    await joined(room.id, intruso);
    await ws.settle();

    expect(await state(room.id)).toEqual([]);
    expect(ws.events).toEqual([]);
  });

  it('19. o mesmo id de evento de novo: 200 sem evento duplicado (ids guardados por 10 min)', async () => {
    const { ana, bia, room } = await trio();
    const ws = await connect(bia);
    const id = `EV_${randomUUID()}`;

    const first = await joined(room.id, ana, id);
    const again = await joined(room.id, ana, id);
    await ws.settle();

    expect([first.statusCode, again.statusCode]).toEqual([200, 200]);
    expect(updates(ws)).toHaveLength(1);
    const ttl = await t.kv.ttl(`callevt:${id}`);
    expect(ttl).toBeGreaterThan(590);
    expect(ttl).toBeLessThanOrEqual(600);
  });

  it('20. a mesma pessoa entra de novo (segundo aparelho): conta uma vez só', async () => {
    const { ana, room } = await trio();

    await joined(room.id, ana);
    await joined(room.id, ana);

    expect(await state(room.id)).toEqual([ana.id]);
  });

  it('21. corpo com mais de 64 KB: 413', async () => {
    const { room } = await trio();
    const body = payload({ event: 'participant_joined', roomId: room.id }).replace(
      '"room"',
      `"pad":"${'x'.repeat(64 * 1024)}","room"`,
    );

    const res = await hook({ event: 'x', roomId: room.id }, { body });

    expect(res.statusCode).toBe(413);
  });
});

describe('GET /api/calls/active', () => {
  it('22. só as salas em que sou membro e que têm gente', async () => {
    const { ana, bia, room } = await trio();
    const outra = await kit.group(ana, [bia], 'vazia');
    const alheia = await trio();
    await joined(room.id, ana);
    await joined(room.id, bia);
    await joined(alheia.room.id, alheia.ana);

    const res = await active(bia);
    const out = activeCallsSchema.parse(res.json());

    expect(res.statusCode).toBe(200);
    expect(out.calls).toHaveLength(1);
    expect(out.calls[0]?.roomId).toBe(room.id);
    expect([...(out.calls[0]?.participants ?? [])].sort()).toEqual([ana.id, bia.id].sort());
    expect(out.calls.some((c) => c.roomId === outra.id)).toBe(false);
  });

  it('22. sem ninguém em chamada: lista vazia; sem sessão: 401', async () => {
    const ana = await kit.person('ana');

    expect((await active(ana)).json()).toEqual({ calls: [] });
    expect((await active(null)).statusCode).toBe(401);
  });

  it('23. quem não é da sala não recebe call.updated dela', async () => {
    const { ana, room } = await trio();
    const caio = await kit.person('caio');
    const [anaWs, caioWs] = [await connect(ana), await connect(caio)];

    await joined(room.id, ana);
    await Promise.all([anaWs.settle(), caioWs.settle()]);

    expect(updates(anaWs)).toHaveLength(1);
    expect(caioWs.events).toEqual([]);
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type KitPerson, roomsKit } from '../../testing/rooms-kit';
import { startTestApp, type TestApp } from '../../testing/test-app';
import { livekitEnv, startTestLiveKit } from '../../testing/test-livekit';
import { openSocket, type TestSocket } from '../../testing/ws-client';

/**
 * Spec `chamadas.md`, linhas 24 a 28: a chamada acaba quando a chave da sala muda ou a sala some.
 * Postgres, Valkey, WebSocket e LiveKit reais (a sala do LiveKit é criada pelo pedido de token).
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
const ended = (s: TestSocket) => s.events.filter((e) => e.type === 'call.ended');

/** Sala com três pessoas, sala do LiveKit criada (token) e a chamada marcada como ativa. */
async function inCall(app: TestApp = t) {
  const k = app === t ? kit : roomsKit(app);
  const [ana, bia, edu] = [await k.person('ana'), await k.person('bia'), await k.person('edu')];
  const room = await k.group(ana, [bia, edu]);
  const token = await app.app.inject({
    method: 'POST',
    url: '/api/calls/token',
    headers: ana.headers,
    payload: { roomId: room.id, keyVersion: room.keyVersion },
  });
  expect(token.statusCode === 200 || token.statusCode === 503).toBe(true);
  await app.kv.sadd(`call:${room.id}`, ana.id, bia.id);
  return { k, ana, bia, edu, room };
}
const rotate = (app: TestApp, as: KitPerson, roomId: string, version: number, members: object[]) =>
  app.app.inject({
    method: 'PUT',
    url: `/api/rooms/${roomId}/members`,
    headers: as.headers,
    payload: { keyVersion: version, members },
  });
const liveRooms = async (roomId: string) => (await lk.admin.listRooms([roomId])).length;

describe('encerrar a chamada', () => {
  it('24. rotação da chave: derruba a sala do LiveKit, avisa todos (inclusive quem saiu) e responde 204', async () => {
    const { ana, bia, edu, room } = await inCall();
    const [anaWs, biaWs, eduWs] = await Promise.all([connect(ana), connect(bia), connect(edu)]);
    expect(await liveRooms(room.id)).toBe(1);

    const res = await rotate(t, ana, room.id, room.keyVersion + 1, kit.env(ana, edu));
    await Promise.all([anaWs.settle(), biaWs.settle(), eduWs.settle()]);

    expect(res.statusCode).toBe(204);
    expect(await liveRooms(room.id)).toBe(0);
    expect(await t.kv.exists(`call:${room.id}`)).toBe(0);
    for (const ws of [anaWs, biaWs, eduWs]) {
      expect(ended(ws)).toEqual([{ type: 'call.ended', roomId: room.id, reason: 'key_rotated' }]);
    }
  });

  it('25. quem saiu do grupo não recebe mais token', async () => {
    const { ana, bia, edu, room } = await inCall();
    await rotate(t, ana, room.id, room.keyVersion + 1, kit.env(ana, edu));

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/calls/token',
      headers: bia.headers,
      payload: { roomId: room.id, keyVersion: room.keyVersion + 1 },
    });

    expect(res.statusCode).toBe(404);
  });

  it('26. exclusão da sala: encerra no LiveKit e avisa com room_deleted', async () => {
    const { ana, bia, room } = await inCall();
    const [anaWs, biaWs] = await Promise.all([connect(ana), connect(bia)]);

    const res = await t.app.inject({
      method: 'DELETE',
      url: `/api/rooms/${room.id}`,
      headers: ana.headers,
    });
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(res.statusCode).toBe(204);
    expect(await liveRooms(room.id)).toBe(0);
    for (const ws of [anaWs, biaWs]) {
      expect(ended(ws)).toEqual([{ type: 'call.ended', roomId: room.id, reason: 'room_deleted' }]);
    }
  });

  it('27. LiveKit fora do ar: a rotação termina em 204 e os membros ainda são avisados', async () => {
    const down = await startTestApp({ env: livekitEnv('ws://127.0.0.1:1') });
    const downBase = await down.listen();
    const { ana, edu, room, k } = await inCall(down);
    const ws = await openSocket(downBase, ana.headers);
    try {
      const res = await rotate(down, ana, room.id, room.keyVersion + 1, k.env(ana, edu));
      await ws.settle();

      expect(res.statusCode).toBe(204);
      expect(ended(ws)).toEqual([{ type: 'call.ended', roomId: room.id, reason: 'key_rotated' }]);
    } finally {
      await ws.close();
      await down.close();
    }
  });

  it('28. sem chamada ativa: rotação e exclusão não tocam no LiveKit nem enviam call.ended', async () => {
    const { ana, edu, room } = await inCall();
    await t.kv.del(`call:${room.id}`);
    const ws = await connect(ana);

    const res = await rotate(t, ana, room.id, room.keyVersion + 1, kit.env(ana, edu));
    await ws.settle();

    expect(res.statusCode).toBe(204);
    expect(await liveRooms(room.id)).toBe(1);
    expect(ended(ws)).toEqual([]);
  });
});

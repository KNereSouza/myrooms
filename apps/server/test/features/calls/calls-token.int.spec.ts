import { randomUUID } from 'node:crypto';
import { callTokenSchema } from '@myrooms/shared-types';
import { eq, or } from 'drizzle-orm';
import { TokenVerifier } from 'livekit-server-sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { LIVEKIT_TEST } from '../../support/global-setup';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { livekitEnv, startTestLiveKit } from '../../support/test-livekit';

/**
 * Spec `chamadas.md`, linhas 1 a 11: `POST /api/calls/token`. Postgres, Valkey e LiveKit reais: o
 * token é conferido por quem o emitiu (o verificador do SDK) e aceito pelo servidor do LiveKit.
 */
let t: TestApp;
let kit: ReturnType<typeof roomsKit>;
const lk = startTestLiveKit();

beforeAll(async () => {
  t = await startTestApp({ env: livekitEnv(lk.url) });
  kit = roomsKit(t);
});
afterAll(() => t.close());

const verifier = new TokenVerifier(LIVEKIT_TEST.apiKey, LIVEKIT_TEST.apiSecret);

const ask = (as: KitPerson | null, payload: unknown, app: TestApp = t) =>
  app.app.inject({
    method: 'POST',
    url: '/api/calls/token',
    ...(as ? { headers: as.headers } : {}),
    payload: payload as object,
  });

async function trio() {
  const [ana, bia, edu] = [
    await kit.person('ana'),
    await kit.person('bia'),
    await kit.person('edu'),
  ];
  const room = await kit.group(ana, [bia, edu]);
  return { ana, bia, edu, room };
}

describe('token', () => {
  it('1. membro de grupo com a versão atual: 200 e JWT com a sala, a identidade e só as permissões da chamada', async () => {
    const { bia, room } = await trio();

    const res = await ask(bia, { roomId: room.id, keyVersion: room.keyVersion });
    const out = callTokenSchema.parse(res.json());
    const claims = await verifier.verify(out.token);

    expect(res.statusCode).toBe(200);
    expect(out.url).toBe(lk.url);
    expect(claims.sub).toBe(bia.id);
    expect(claims.name).toBeTruthy();
    expect(claims.video).toMatchObject({
      room: room.id,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });
    expect(claims.video?.roomAdmin).toBeFalsy();
    expect(claims.video?.roomCreate).toBeFalsy();
  });

  it('1. a validade do token é CALL_TOKEN_TTL_SECONDS (120 s) e expiresAt bate com o exp', async () => {
    const { ana, room } = await trio();

    const before = Math.floor(Date.now() / 1000);
    const res = await ask(ana, { roomId: room.id, keyVersion: room.keyVersion });
    const out = callTokenSchema.parse(res.json());
    const claims = await verifier.verify(out.token);

    expect(claims.exp).toBeGreaterThanOrEqual(before + 120);
    expect(claims.exp).toBeLessThanOrEqual(before + 122);
    expect(Math.floor(new Date(out.expiresAt).getTime() / 1000)).toBe(claims.exp);
  });

  it('2. membro de uma DM com amizade: 200', async () => {
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.dm(ana, bia);

    const res = await ask(ana, { roomId: room.id, keyVersion: room.keyVersion });

    expect(res.statusCode).toBe(200);
    expect((await verifier.verify(callTokenSchema.parse(res.json()).token)).video?.room).toBe(
      room.id,
    );
  });

  it('10. o LiveKit real aceita o token e recusa um adulterado (e o room é o da sala pedida)', async () => {
    const { ana, room } = await trio();
    const other = await trio();

    const mine = callTokenSchema.parse(
      (await ask(ana, { roomId: room.id, keyVersion: room.keyVersion })).json(),
    ).token;
    const theirs = callTokenSchema.parse(
      (await ask(other.ana, { roomId: other.room.id, keyVersion: other.room.keyVersion })).json(),
    ).token;
    const forged = `${mine.slice(0, -4)}AAAA`;

    expect(await lk.validate(mine)).toBe(200);
    expect(await lk.validate(forged)).toBe(401);
    expect((await verifier.verify(mine)).video?.room).toBe(room.id);
    expect((await verifier.verify(theirs)).video?.room).toBe(other.room.id);
    expect(other.room.id).not.toBe(room.id);
  });

  it('3. a sala do LiveKit é criada uma vez, mesmo com pedidos ao mesmo tempo', async () => {
    const { ana, bia, edu, room } = await trio();
    const body = { roomId: room.id, keyVersion: room.keyVersion };

    const results = await Promise.all([ask(ana, body), ask(bia, body), ask(edu, body)]);
    await ask(ana, body);
    const rooms = await lk.admin.listRooms([room.id]);

    expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    expect(rooms).toHaveLength(1);
    expect(rooms[0]?.name).toBe(room.id);
  });

  it('4. sem sessão: 401', async () => {
    const { room } = await trio();

    expect((await ask(null, { roomId: room.id, keyVersion: 1 })).statusCode).toBe(401);
  });

  it('5. não é membro, sala inexistente e id inválido: 404 NOT_FOUND idêntico', async () => {
    const { room } = await trio();
    const stranger = await kit.person('intruso');

    const notMember = await ask(stranger, { roomId: room.id, keyVersion: 1 });
    const missing = await ask(stranger, { roomId: randomUUID(), keyVersion: 1 });
    const malformed = await ask(stranger, { roomId: 'nao-e-uuid', keyVersion: 1 });

    for (const res of [notMember, missing, malformed]) {
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual(notMember.json());
    }
    expect(notMember.json().error.code).toBe('NOT_FOUND');
  });

  it('5. quem foi removido da sala deixa de receber token', async () => {
    const { ana, bia, edu, room } = await trio();
    const out = await t.app.inject({
      method: 'PUT',
      url: `/api/rooms/${room.id}/members`,
      headers: ana.headers,
      payload: { keyVersion: room.keyVersion + 1, members: kit.env(ana, edu) },
    });

    expect(out.statusCode).toBe(204);
    expect((await ask(bia, { roomId: room.id, keyVersion: room.keyVersion + 1 })).statusCode).toBe(
      404,
    );
  });

  it('6. DM cuja amizade acabou: 403 NOT_FRIENDS', async () => {
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.dm(ana, bia);
    await t.db
      .delete(schema.friendships)
      .where(
        or(eq(schema.friendships.requesterId, ana.id), eq(schema.friendships.addresseeId, ana.id)),
      );

    const res = await ask(ana, { roomId: room.id, keyVersion: room.keyVersion });

    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('NOT_FRIENDS');
  });

  it('7. versão diferente da atual: 409 STALE_KEY_VERSION com a versão atual', async () => {
    const { ana, edu, room } = await trio();
    await t.app.inject({
      method: 'PUT',
      url: `/api/rooms/${room.id}/members`,
      headers: ana.headers,
      payload: { keyVersion: room.keyVersion + 1, members: kit.env(ana, edu) },
    });

    const old = await ask(ana, { roomId: room.id, keyVersion: room.keyVersion });
    const future = await ask(ana, { roomId: room.id, keyVersion: room.keyVersion + 5 });

    for (const res of [old, future]) {
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe('STALE_KEY_VERSION');
      expect(res.json().error.details).toEqual({ currentKeyVersion: room.keyVersion + 1 });
    }
  });

  it.each([
    ['sem roomId', { keyVersion: 1 }],
    ['sem keyVersion', { roomId: randomUUID() }],
    ['keyVersion 0', { roomId: randomUUID(), keyVersion: 0 }],
    ['keyVersion texto', { roomId: randomUUID(), keyVersion: '1' }],
    ['campo a mais', { roomId: randomUUID(), keyVersion: 1, admin: true }],
  ])('8. corpo inválido (%s): 400 VALIDATION_ERROR', async (_name, body) => {
    const ana = await kit.person('ana');

    const res = await ask(ana, body);

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('9. mais de 20 pedidos por minuto por pessoa: 429 RATE_LIMITED nos excedentes', async () => {
    const { ana, bia, room } = await trio();
    const body = { roomId: room.id, keyVersion: room.keyVersion };

    const results: number[] = [];
    for (let i = 0; i < 21; i++) {
      results.push((await ask(ana, body)).statusCode);
    }

    expect(results.slice(0, 20).every((c) => c === 200)).toBe(true);
    expect(results[20]).toBe(429);
    expect((await ask(bia, body)).statusCode).toBe(200);
  });

  it('11. LiveKit fora do ar: 503 CALLS_UNAVAILABLE, sem detalhes internos', async () => {
    const down = await startTestApp({ env: livekitEnv('ws://127.0.0.1:1') });
    try {
      const k = roomsKit(down);
      const [ana, bia] = [await k.person('ana'), await k.person('bia')];
      const room = await k.group(ana, [bia]);

      const res = await ask(ana, { roomId: room.id, keyVersion: room.keyVersion }, down);

      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({
        error: { code: 'CALLS_UNAVAILABLE', message: expect.any(String) },
      });
      expect(res.body).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|fetch/i);
    } finally {
      await down.close();
    }
  });
});

describe('url pública', () => {
  it('devolve LIVEKIT_PUBLIC_URL, e não o endereço interno, quando configurada', async () => {
    const pub = await startTestApp({
      env: { ...livekitEnv(lk.url), LIVEKIT_PUBLIC_URL: 'wss://live.example.com' },
    });
    try {
      const k = roomsKit(pub);
      const [ana, bia] = [await k.person('ana'), await k.person('bia')];
      const room = await k.group(ana, [bia]);

      const out = callTokenSchema.parse(
        (await ask(ana, { roomId: room.id, keyVersion: room.keyVersion }, pub)).json(),
      );

      expect(out.url).toBe('wss://live.example.com');
    } finally {
      await pub.close();
    }
  });
});

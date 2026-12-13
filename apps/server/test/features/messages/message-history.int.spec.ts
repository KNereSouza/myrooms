import { messagesPageSchema } from '@myrooms/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';

/** Spec `salas-chat.md`, linhas 43 a 48: histórico paginado por cursor. Postgres real. */
let t: TestApp;
let kit: ReturnType<typeof roomsKit>;

beforeAll(async () => {
  t = await startTestApp();
  kit = roomsKit(t);
});
afterAll(() => t.close());

const get = (as: KitPerson, roomId: string, query = '') =>
  t.app.inject({
    method: 'GET',
    url: `/api/rooms/${roomId}/messages${query}`,
    headers: as.headers,
  });

/** `count` mensagens da sala, uma por segundo a partir de `start`; `sameInstant` as põe todas no mesmo instante. */
async function fill(
  roomId: string,
  senderId: string,
  count: number,
  opts: { sameInstant?: boolean; keyVersion?: number } = {},
) {
  const start = Date.parse('2026-01-01T00:00:00Z');
  const rows = Array.from({ length: count }, (_, i) => ({
    roomId,
    senderId,
    keyVersion: opts.keyVersion ?? 1,
    ciphertext: 'AAAA',
    iv: 'AAAAAAAAAAAAAAAA',
    createdAt: new Date(opts.sameInstant ? start : start + i * 1000),
  }));
  return (
    await t.db.insert(schema.messages).values(rows).returning({ id: schema.messages.id })
  ).map((r) => r.id);
}

async function setup() {
  const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
  const room = await kit.group(ana, [bia]);
  return { ana, bia, room };
}

describe('histórico', () => {
  it('43 a 45. páginas de 50 das mais novas para as mais antigas, sem repetir nem pular; a última traz nextBefore null', async () => {
    const { ana, room } = await setup();
    const ids = await fill(room.id, ana.id, 120);

    const seen: string[] = [];
    let before: string | null = null;
    const nexts: Array<string | null> = [];
    do {
      const res = await get(ana, room.id, `?limit=50${before ? `&before=${before}` : ''}`);
      expect(res.statusCode).toBe(200);
      const page = messagesPageSchema.parse(res.json());
      seen.push(...page.messages.map((m) => m.id));
      nexts.push(page.nextBefore);
      before = page.nextBefore;
    } while (before);

    expect(seen).toEqual([...ids].reverse());
    expect(nexts.map((n) => n === null)).toEqual([false, false, true]);
  });

  it('44. mensagens no mesmo instante também não se repetem nem se perdem entre páginas', async () => {
    const { ana, room } = await setup();
    const ids = await fill(room.id, ana.id, 7, { sameInstant: true });

    const seen: string[] = [];
    let before: string | null = null;
    do {
      const page = messagesPageSchema.parse(
        (await get(ana, room.id, `?limit=3${before ? `&before=${before}` : ''}`)).json(),
      );
      seen.push(...page.messages.map((m) => m.id));
      before = page.nextBefore;
    } while (before);

    expect(seen).toHaveLength(7);
    expect(new Set(seen)).toEqual(new Set(ids));
  });

  it.each([['?limit=101'], ['?limit=0'], ['?before=nao-e-uuid'], ['?limit=x'], ['?extra=1']])(
    '46. %s: 400 VALIDATION_ERROR',
    async (query) => {
      const { ana, room } = await setup();

      const res = await get(ana, room.id, query);

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    },
  );

  it('cursor de outra sala: 400 VALIDATION_ERROR', async () => {
    const { ana, bia, room } = await setup();
    const other = await kit.group(ana, [bia], 'outra');
    const [foreign] = await fill(other.id, ana.id, 1);

    const res = await get(ana, room.id, `?before=${foreign}`);

    expect(res.statusCode).toBe(400);
  });

  it('47. quem entrou na v2 só vê mensagens de keyVersion 2 em diante', async () => {
    const { ana, bia, room } = await setup();
    const caio = await kit.person('caio');
    await kit.befriend(ana, caio);
    await fill(room.id, ana.id, 3, { keyVersion: 1 });
    const res = await t.app.inject({
      method: 'PUT',
      url: `/api/rooms/${room.id}/members`,
      headers: ana.headers,
      payload: { keyVersion: 2, members: kit.env(ana, bia, caio) },
    });
    expect(res.statusCode).toBe(204);
    const newer = await fill(room.id, ana.id, 2, { keyVersion: 2 });

    const caioPage = messagesPageSchema.parse((await get(caio, room.id)).json());
    const biaPage = messagesPageSchema.parse((await get(bia, room.id)).json());

    expect(caioPage.messages.map((m) => m.id).sort()).toEqual([...newer].sort());
    expect(biaPage.messages).toHaveLength(5);
  });

  it('48. quem não é membro, sala inexistente e id inválido: 404 NOT_FOUND', async () => {
    const { room } = await setup();
    const caio = await kit.person('caio');

    for (const id of [room.id, '3b241101-e2bb-4255-8caf-4136c566a962', 'x']) {
      const res = await get(caio, id);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    }
    expect(
      (await t.app.inject({ method: 'GET', url: `/api/rooms/${room.id}/messages` })).statusCode,
    ).toBe(401);
  });
});

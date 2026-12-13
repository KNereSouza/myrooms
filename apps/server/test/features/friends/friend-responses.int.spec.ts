import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/** Spec `amigos-presenca.md`, linhas 15 a 26: `PATCH` e `DELETE /api/friends/:id`. */
let t: TestApp;
interface TestUser {
  id: string;
  email: string;
  role: 'user';
}
const user = (name: string): TestUser => ({
  id: `user-${name}`,
  email: `${name}@example.com`,
  role: 'user',
});

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());

/** Cada teste ganha um trio novo (a, b, c) e uma linha `requester → addressee` no status pedido. */
let n = 0;
async function setup(status: 'pending' | 'accepted' | 'blocked' = 'pending') {
  n++;
  const [a, b, c] = [user(`a${n}`), user(`b${n}`), user(`c${n}`)] as [TestUser, TestUser, TestUser];
  await Promise.all([a, b, c].map((u) => t.seedUser(u)));
  const [row] = await t.db
    .insert(schema.friendships)
    .values({ requesterId: a.id, addresseeId: b.id, status })
    .returning();
  if (!row) {
    throw new Error('linha não criada');
  }
  return { a, b, c, id: row.id };
}

const patch = (as: TestUser, id: string, payload: object) =>
  t.app.inject({ method: 'PATCH', url: `/api/friends/${id}`, headers: t.as(as), payload });
const del = (as: TestUser, id: string) =>
  t.app.inject({ method: 'DELETE', url: `/api/friends/${id}`, headers: t.as(as) });
const rowOf = async (id: string) =>
  (await t.db.select().from(schema.friendships).where(eq(schema.friendships.id, id)))[0];

describe('PATCH accept', () => {
  it('15. o destinatário aceita: 200 accepted', async () => {
    const { b, id } = await setup();

    const res = await patch(b, id, { action: 'accept' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, status: 'accepted' });
    expect((await rowOf(id))?.status).toBe('accepted');
  });

  it('16. quem pediu não aceita o próprio pedido: 403 e a linha não muda', async () => {
    const { a, id } = await setup();

    const res = await patch(a, id, { action: 'accept' });

    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'FORBIDDEN' } });
    expect((await rowOf(id))?.status).toBe('pending');
  });

  it('17. aceitar o que já está aceito: 409 NOT_PENDING', async () => {
    const { b, id } = await setup('accepted');

    const res = await patch(b, id, { action: 'accept' });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_PENDING' } });
  });
});

describe('PATCH reject', () => {
  it('18. o destinatário recusa: 204 e a linha é apagada', async () => {
    const { b, id } = await setup();

    const res = await patch(b, id, { action: 'reject' });

    expect(res.statusCode).toBe(204);
    expect(await rowOf(id)).toBeUndefined();
  });

  it('quem pediu não recusa o próprio pedido (403) e amizade aceita não se recusa (409)', async () => {
    const mine = await setup();
    expect((await patch(mine.a, mine.id, { action: 'reject' })).statusCode).toBe(403);
    expect(await rowOf(mine.id)).toBeDefined();

    const friends = await setup('accepted');
    const res = await patch(friends.b, friends.id, { action: 'reject' });
    expect(res.statusCode).toBe(409);
    expect(await rowOf(friends.id)).toBeDefined();
  });
});

describe('PATCH block', () => {
  it.each([
    ['pending', 'a'],
    ['pending', 'b'],
    ['accepted', 'a'],
    ['accepted', 'b'],
  ] as const)('19. %s: %s bloqueia e vira o requesterId', async (status, who) => {
    const s = await setup(status);
    const [actor, other] = who === 'a' ? [s.a, s.b] : [s.b, s.a];

    const res = await patch(actor, s.id, { action: 'block' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'blocked',
      requesterId: actor.id,
      addresseeId: other.id,
    });
    expect(await rowOf(s.id)).toMatchObject({ status: 'blocked', requesterId: actor.id });
  });

  it('bloquear de novo quem já está bloqueado por você é idempotente (200)', async () => {
    const { a, id } = await setup('blocked');

    const res = await patch(a, id, { action: 'block' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'blocked', requesterId: a.id });
  });
});

describe('o bloqueado não enxerga a linha', () => {
  it.each(['accept', 'reject', 'block'])('20. %s: 404 NOT_FOUND e nada muda', async (action) => {
    const { b, id } = await setup('blocked'); // a bloqueou b

    const res = await patch(b, id, { action });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect(await rowOf(id)).toMatchObject({ status: 'blocked' });
  });

  it('24. o bloqueado faz DELETE: 404 e a linha segue', async () => {
    const { b, id } = await setup('blocked');

    const res = await del(b, id);

    expect(res.statusCode).toBe(404);
    expect(await rowOf(id)).toBeDefined();
  });
});

describe('DELETE', () => {
  it.each(['a', 'b'] as const)(
    '21. amizade aceita: %s desfaz (204, linha apagada)',
    async (who) => {
      const s = await setup('accepted');

      const res = await del(s[who], s.id);

      expect(res.statusCode).toBe(204);
      expect(await rowOf(s.id)).toBeUndefined();
    },
  );

  it('22. quem pediu cancela o pedido pendente: 204', async () => {
    const { a, id } = await setup();

    expect((await del(a, id)).statusCode).toBe(204);
    expect(await rowOf(id)).toBeUndefined();
  });

  it('23. o bloqueador desbloqueia: 204 e o par fica livre para pedir de novo', async () => {
    const { a, b, id } = await setup('blocked');

    expect((await del(a, id)).statusCode).toBe(204);
    expect(await rowOf(id)).toBeUndefined();
    const again = await t.app.inject({
      method: 'POST',
      url: '/api/friends/requests',
      headers: t.as(a),
      payload: { addresseeEmail: b.email },
    });
    expect(again.statusCode).toBe(201);
  });
});

describe('quem não é parte e entradas inválidas', () => {
  it('25. terceiro: 404 NOT_FOUND em PATCH e DELETE, e a linha segue', async () => {
    const { c, id } = await setup('accepted');

    for (const res of [await patch(c, id, { action: 'block' }), await del(c, id)]) {
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    }
    expect(await rowOf(id)).toMatchObject({ status: 'accepted' });
  });

  it('25. id que não existe: 404', async () => {
    const { a } = await setup();
    const missing = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

    expect((await patch(a, missing, { action: 'accept' })).statusCode).toBe(404);
    expect((await del(a, missing)).statusCode).toBe(404);
  });

  it('26. id que não é UUID, ação desconhecida ou corpo vazio: 400', async () => {
    const { b, id } = await setup();

    expect((await patch(b, 'nao-e-uuid', { action: 'accept' })).statusCode).toBe(400);
    expect((await del(b, 'nao-e-uuid')).statusCode).toBe(400);
    expect((await patch(b, id, { action: 'ban' })).statusCode).toBe(400);
    expect((await patch(b, id, {})).statusCode).toBe(400);
    expect((await rowOf(id))?.status).toBe('pending');
  });

  it('exige sessão (401)', async () => {
    const { id } = await setup();

    const p = await t.app.inject({ method: 'PATCH', url: `/api/friends/${id}`, payload: {} });
    const d = await t.app.inject({ method: 'DELETE', url: `/api/friends/${id}` });

    expect([p.statusCode, d.statusCode]).toEqual([401, 401]);
  });
});

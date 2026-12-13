import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/** Spec `amigos-presenca.md`, linhas 1 a 2, 4 a 10 e 12 a 14: `POST /api/friends/requests`. */
let t: TestApp;
const user = (name: string) => ({
  id: `user-${name}`,
  email: `${name}@example.com`,
  role: 'user' as const,
});
const ana = user('ana');
const bia = user('bia');

beforeAll(async () => {
  t = await startTestApp();
  await Promise.all([ana, bia].map((u) => t.seedUser(u)));
});
afterAll(() => t.close());

const ask = (from: ReturnType<typeof user>, addresseeEmail: unknown) =>
  t.app.inject({
    method: 'POST',
    url: '/api/friends/requests',
    headers: t.as(from),
    payload: { addresseeEmail },
  });

const rowsOf = (a: string, b: string) =>
  t.db
    .select()
    .from(schema.friendships)
    .then((rows) =>
      rows.filter(
        (r) =>
          (r.requesterId === a && r.addresseeId === b) ||
          (r.requesterId === b && r.addresseeId === a),
      ),
    );

/** Cada teste de regra usa um par novo, para não depender da ordem. */
let n = 0;
async function pair() {
  n++;
  const [a, b] = [user(`a${n}`), user(`b${n}`)];
  if (!a || !b) {
    throw new Error('par inválido');
  }
  await Promise.all([t.seedUser(a), t.seedUser(b)]);
  return { a, b };
}

describe('POST /api/friends/requests', () => {
  it('1. cria o pedido pendente com o solicitante certo', async () => {
    const res = await ask(ana, bia.email);

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      status: 'pending',
      requesterId: ana.id,
      addresseeId: bia.id,
    });
  });

  it('2. casa o e-mail ignorando maiúsculas e espaços', async () => {
    const { a, b } = await pair();

    const res = await ask(a, `  ${b.email.toUpperCase()} `);

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ addresseeId: b.id });
  });

  it('4. pedir o próprio e-mail: 400 CANNOT_ADD_SELF', async () => {
    const res = await ask(ana, ana.email);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'CANNOT_ADD_SELF' } });
  });

  it('5. e-mail sem conta: 404 USER_NOT_FOUND', async () => {
    const res = await ask(ana, 'ninguem@example.com');

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'USER_NOT_FOUND' } });
  });

  it('6. quem foi bloqueado recebe o mesmo 404 e nada é gravado', async () => {
    const { a, b } = await pair();
    await t.db
      .insert(schema.friendships)
      .values({ requesterId: b.id, addresseeId: a.id, status: 'blocked' });

    const res = await ask(a, b.email);

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'USER_NOT_FOUND' } });
    expect(await rowsOf(a.id, b.id)).toMatchObject([{ status: 'blocked', requesterId: b.id }]);
  });

  it('7. pedir a quem você bloqueou: 409 USER_BLOCKED', async () => {
    const { a, b } = await pair();
    await t.db
      .insert(schema.friendships)
      .values({ requesterId: a.id, addresseeId: b.id, status: 'blocked' });

    const res = await ask(a, b.email);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'USER_BLOCKED' } });
  });

  it('8. pedir de novo o que já está pendente: 409 ALREADY_REQUESTED', async () => {
    const { a, b } = await pair();
    await ask(a, b.email);

    const res = await ask(a, b.email);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'ALREADY_REQUESTED' } });
    expect(await rowsOf(a.id, b.id)).toHaveLength(1);
  });

  it('9. pedir a quem já é amigo: 409 ALREADY_FRIENDS', async () => {
    const { a, b } = await pair();
    await t.db
      .insert(schema.friendships)
      .values({ requesterId: b.id, addresseeId: a.id, status: 'accepted' });

    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const res = await ask(from, to.email);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: { code: 'ALREADY_FRIENDS' } });
    }
  });

  it('10. pedidos cruzados viram amizade (200 accepted, uma linha só)', async () => {
    const { a, b } = await pair();
    const first = await ask(b, a.email);
    expect(first.statusCode).toBe(201);

    const res = await ask(a, b.email);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: first.json().id, status: 'accepted' });
    expect(await rowsOf(a.id, b.id)).toMatchObject([{ status: 'accepted' }]);
  });

  it('11. dois pedidos cruzados e simultâneos terminam em uma amizade só', async () => {
    const { a, b } = await pair();

    const [x, y] = await Promise.all([ask(a, b.email), ask(b, a.email)]);

    expect([x.statusCode, y.statusCode].sort()).toEqual([200, 201]);
    expect(await rowsOf(a.id, b.id)).toMatchObject([{ status: 'accepted' }]);
  });

  it('12. exige sessão (401)', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/friends/requests',
      payload: { addresseeEmail: bia.email },
    });

    expect(res.statusCode).toBe(401);
  });

  it.each([['bia'], [''], [42], [null]])(
    '13. corpo inválido (%j): 400 VALIDATION_ERROR',
    async (v) => {
      const res = await ask(ana, v);

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    },
  );

  it('14. o 11º pedido no mesmo minuto: 429 (o limite é por usuário)', async () => {
    const spammer = user('spammer');
    const other = user('other');
    await Promise.all([spammer, other].map((u) => t.seedUser(u)));
    const targets = Array.from({ length: 11 }, (_, i) => user(`alvo${i}`));
    await Promise.all(targets.map((u) => t.seedUser(u)));

    const codes: number[] = [];
    for (const target of targets) {
      codes.push((await ask(spammer, target.email)).statusCode);
    }

    expect(codes.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(codes[10]).toBe(429);
    // Outro usuário não é afetado.
    expect((await ask(other, bia.email)).statusCode).toBe(201);
  });
});

it('não grava nada quando o pedido é recusado', async () => {
  const before = await t.db.select().from(schema.friendships);
  await ask(ana, 'ninguem@example.com');
  await ask(ana, ana.email);
  expect(await t.db.select().from(schema.friendships)).toHaveLength(before.length);
  expect(await t.db.select().from(schema.users).where(eq(schema.users.id, ana.id))).toHaveLength(1);
});

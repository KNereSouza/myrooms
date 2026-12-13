import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 3b da spec `auth-integracao.md` (linhas 19 a 21): banimento pelo plugin admin do Better Auth
 * e rotas `/api/auth/admin/*` só para admin. Decisão D2: banir revoga as sessões na hora.
 */
let t: TestApp;
const WEB = 'http://localhost:5173';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
  await t.db.insert(schema.allowedEmails).values({ email: 'chefe@example.com', role: 'admin' });
});
afterAll(() => t.close());

const invite = (email: string) => t.db.insert(schema.allowedEmails).values({ email, role: 'user' });

const userId = async (email: string) => {
  const [row] = await t.db.select().from(schema.users).where(eq(schema.users.email, email));
  return row?.id ?? '';
};

const post = (url: string, cookie: string, payload: object) =>
  t.app.inject({
    method: 'POST',
    url,
    headers: { cookie, origin: WEB, 'content-type': 'application/json' },
    payload,
  });

const me = (cookie: string) =>
  t.app.inject({ method: 'GET', url: '/api/users/me', headers: { cookie } });

function adminLogin() {
  return t.signInWithIdToken({ email: 'chefe@example.com', name: 'Chefe' });
}

describe('19. banir um usuário', () => {
  it('revoga as sessões na hora: o cookie antigo passa a 401', async () => {
    await invite('vic@example.com');
    const victim = await t.signInWithIdToken({ email: 'vic@example.com', name: 'Vic' });
    expect((await me(victim.cookie)).statusCode).toBe(200);

    const admin = await adminLogin();
    const ban = await post('/api/auth/admin/ban-user', admin.cookie, {
      userId: await userId('vic@example.com'),
      banReason: 'teste',
    });
    expect(ban.statusCode).toBe(200);

    expect((await me(victim.cookie)).statusCode).toBe(401);
    expect(
      await t.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.userId, await userId('vic@example.com'))),
    ).toHaveLength(0);
  });

  it('defesa em profundidade: sessão que sobreviva ao banimento recebe 403 BANNED', async () => {
    await invite('wal@example.com');
    const victim = await t.signInWithIdToken({ email: 'wal@example.com', name: 'Wal' });
    // Banimento direto no banco, sem revogar a sessão (o guard do app é a segunda barreira).
    await t.db
      .update(schema.users)
      .set({ banned: true })
      .where(eq(schema.users.email, 'wal@example.com'));

    const res = await me(victim.cookie);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'BANNED' } });
  });
});

describe('20. usuário banido tenta entrar de novo', () => {
  it('o login é recusado e nenhuma sessão nova nasce', async () => {
    await invite('xan@example.com');
    await t.signInWithIdToken({ email: 'xan@example.com', name: 'Xan' });
    const admin = await adminLogin();
    await post('/api/auth/admin/ban-user', admin.cookie, {
      userId: await userId('xan@example.com'),
    });

    const again = await t.signInWithIdToken({ email: 'xan@example.com', name: 'Xan' });
    expect(again.statusCode).toBe(403);
    expect(again.cookie).not.toMatch(/session_token=/);
    expect(
      await t.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.userId, await userId('xan@example.com'))),
    ).toHaveLength(0);
  });

  it('desbanir devolve o acesso', async () => {
    await invite('yas@example.com');
    await t.signInWithIdToken({ email: 'yas@example.com', name: 'Yas' });
    const admin = await adminLogin();
    const id = await userId('yas@example.com');
    await post('/api/auth/admin/ban-user', admin.cookie, { userId: id });
    await post('/api/auth/admin/unban-user', admin.cookie, { userId: id });

    const again = await t.signInWithIdToken({ email: 'yas@example.com', name: 'Yas' });
    expect(again.statusCode).toBe(200);
  });
});

describe('21. rotas /api/auth/admin/* só para admin', () => {
  it.each([
    ['ban-user', (id: string) => ({ userId: id })],
    ['unban-user', (id: string) => ({ userId: id })],
    ['set-role', (id: string) => ({ userId: id, role: 'admin' })],
    ['remove-user', (id: string) => ({ userId: id })],
    ['revoke-user-sessions', (id: string) => ({ userId: id })],
  ])('user comum recebe 403 em %s e nada muda', async (rota, body) => {
    await invite(`atk-${rota}@example.com`);
    await invite(`alvo-${rota}@example.com`);
    const attacker = await t.signInWithIdToken({ email: `atk-${rota}@example.com`, name: 'A' });
    await t.signInWithIdToken({ email: `alvo-${rota}@example.com`, name: 'B' });
    const target = await userId(`alvo-${rota}@example.com`);

    const res = await post(`/api/auth/admin/${rota}`, attacker.cookie, body(target));
    expect(res.statusCode).toBe(403);

    const [row] = await t.db.select().from(schema.users).where(eq(schema.users.id, target));
    expect(row).toMatchObject({ role: 'user', banned: false });
    expect(
      await t.db.select().from(schema.sessions).where(eq(schema.sessions.userId, target)),
    ).toHaveLength(1);
  });

  it('list-users também é só para admin', async () => {
    await invite('curioso@example.com');
    const user = await t.signInWithIdToken({ email: 'curioso@example.com', name: 'C' });
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/auth/admin/list-users',
      headers: { cookie: user.cookie },
    });
    expect(res.statusCode).toBe(403);
  });
});

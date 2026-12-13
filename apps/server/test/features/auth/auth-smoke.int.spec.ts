import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 0 da spec `auth-integracao.md`: prova que os dois mecanismos de teste funcionam com a nossa
 * configuração do Better Auth, usando o resolvedor de sessão **real** (nada simulado).
 *  A) `testUtils`: sessão real para um usuário criado direto no banco.
 *  B) login por `idToken`: cadastro de verdade, passando pelo hook da allowlist.
 */
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

describe('mecanismo A: testUtils', () => {
  it('respeita a allowlist: usuário não convidado não é criado', async () => {
    const user = t.authTest.createUser({ email: 'sem-convite@example.com' });
    await expect(t.authTest.saveUser(user)).rejects.toThrow(/EMAIL_NOT_ALLOWED/);
  });

  it('cria uma sessão real que as rotas protegidas aceitam', async () => {
    // O hook da allowlist vale também aqui: sem convite, `saveUser` falha (EMAIL_NOT_ALLOWED).
    await t.db.insert(schema.allowedEmails).values({ email: 'ana@example.com', role: 'user' });
    const user = t.authTest.createUser({ email: 'ana@example.com', name: 'Ana' });
    await t.authTest.saveUser(user);
    const headers = await t.authTest.getAuthHeaders({ userId: user.id });

    const res = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: Object.fromEntries(headers.entries()),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: user.id, email: 'ana@example.com' });
  });

  it('sem cookie a rota protegida responde 401', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/users/me' });
    expect(res.statusCode).toBe(401);
  });
});

describe('mecanismo B: login por idToken', () => {
  it('cadastra e-mail convidado, cria a conta e abre uma sessão real', async () => {
    await t.db.insert(schema.allowedEmails).values({ email: 'bia@example.com', role: 'user' });

    const login = await t.signInWithIdToken({ email: 'bia@example.com', name: 'Bia' });
    expect(login.statusCode).toBe(200);

    const me = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: { cookie: login.cookie },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ email: 'bia@example.com', role: 'user' });
  });

  it('recusa e-mail fora da allowlist e não cria nenhum usuário', async () => {
    const login = await t.signInWithIdToken({ email: 'intruso@example.com', name: 'X' });
    expect(login.statusCode).toBeGreaterThanOrEqual(400);

    const rows = await t.db.select().from(schema.users);
    expect(rows.map((u) => u.email)).not.toContain('intruso@example.com');
  });
});

describe('costura de testes (risco R3 da spec)', () => {
  it('o app padrão não expõe os auxiliares do testUtils', async () => {
    const plain = await startTestApp();
    try {
      const ctx = (await plain.app.services.auth.$context) as unknown as { test?: unknown };
      expect(ctx.test).toBeUndefined();
    } finally {
      await plain.close();
    }
  });
});

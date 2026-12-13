import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedInitialAdmin } from '../../../src/features/auth/seed-initial-admin';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 1 da spec `auth-integracao.md`: cadastro e allowlist (linhas 1 a 8), pela rota real
 * `POST /api/auth/sign-in/social` (login por idToken) contra Postgres real.
 */
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

const invite = (email: string, role: 'user' | 'admin' = 'user') =>
  t.db.insert(schema.allowedEmails).values({ email, role });

const userByEmail = async (email: string) => {
  const [row] = await t.db.select().from(schema.users).where(eq(schema.users.email, email));
  return row;
};

const me = (cookie: string) =>
  t.app.inject({ method: 'GET', url: '/api/users/me', headers: { cookie } });

describe('cadastro por convite', () => {
  it('1. e-mail convidado como user: cria usuário, conta vinculada e sessão', async () => {
    await invite('bia@example.com');

    const login = await t.signInWithIdToken({ email: 'bia@example.com', name: 'Bia' });
    expect(login.statusCode).toBe(200);
    expect(login.cookie).toMatch(/session_token=/);

    const user = await userByEmail('bia@example.com');
    expect(user).toMatchObject({ role: 'user', name: 'Bia' });

    const accounts = await t.db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.userId, user?.id ?? ''));
    expect(accounts).toMatchObject([{ providerId: 'google' }]);

    const sessions = await t.db
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.userId, user?.id ?? ''));
    expect(sessions).toHaveLength(1);

    expect((await me(login.cookie)).statusCode).toBe(200);
  });

  it('2. e-mail convidado como admin: o usuário nasce admin', async () => {
    await invite('chefe@example.com', 'admin');

    const login = await t.signInWithIdToken({ email: 'chefe@example.com', name: 'Chefe' });
    expect(login.statusCode).toBe(200);
    expect((await userByEmail('chefe@example.com'))?.role).toBe('admin');

    const list = await t.app.inject({
      method: 'GET',
      url: '/api/admin/allowlist',
      headers: { cookie: login.cookie },
    });
    expect(list.statusCode).toBe(200);
  });

  it('3. casa com a allowlist ignorando maiúsculas do e-mail do provedor', async () => {
    await invite('caio@example.com');

    const login = await t.signInWithIdToken({ email: 'Caio@Example.COM', name: 'Caio' });
    expect(login.statusCode).toBe(200);
    expect(await userByEmail('caio@example.com')).toBeDefined();
  });

  it('4. e-mail fora da allowlist: recusado e sem nenhum rastro no banco', async () => {
    const before = {
      users: (await t.db.select().from(schema.users)).length,
      accounts: (await t.db.select().from(schema.accounts)).length,
      sessions: (await t.db.select().from(schema.sessions)).length,
    };

    const login = await t.signInWithIdToken({ email: 'intruso@example.com', name: 'X' });
    // 401 (não 403): o erro de domínio sobe sem virar APIError (Fase 5b), para o redirect do OAuth
    // voltar ao app com ?error=; no caminho idToken a recusa aparece como login não concluído.
    expect(login.statusCode).toBe(401);
    expect(login.cookie).not.toMatch(/session_token=/);

    expect({
      users: (await t.db.select().from(schema.users)).length,
      accounts: (await t.db.select().from(schema.accounts)).length,
      sessions: (await t.db.select().from(schema.sessions)).length,
    }).toEqual(before);
  });
});

describe('conta existente', () => {
  it('5. e-mail removido da allowlist depois do cadastro continua entrando', async () => {
    await invite('dani@example.com');
    expect(
      (await t.signInWithIdToken({ email: 'dani@example.com', name: 'Dani' })).statusCode,
    ).toBe(200);

    await t.db
      .delete(schema.allowedEmails)
      .where(eq(schema.allowedEmails.email, 'dani@example.com'));

    const again = await t.signInWithIdToken({ email: 'dani@example.com', name: 'Dani' });
    expect(again.statusCode).toBe(200);
    expect((await me(again.cookie)).statusCode).toBe(200);
  });

  it('6. mudar o role na allowlist depois do cadastro não muda o role da conta', async () => {
    await invite('edu@example.com', 'user');
    await t.signInWithIdToken({ email: 'edu@example.com', name: 'Edu' });

    await t.db
      .update(schema.allowedEmails)
      .set({ role: 'admin' })
      .where(eq(schema.allowedEmails.email, 'edu@example.com'));
    const again = await t.signInWithIdToken({ email: 'edu@example.com', name: 'Edu' });

    expect(again.statusCode).toBe(200);
    expect((await userByEmail('edu@example.com'))?.role).toBe('user');
  });

  it('um segundo login reaproveita a mesma conta (sem duplicar usuário)', async () => {
    await invite('fabi@example.com');
    await t.signInWithIdToken({ email: 'fabi@example.com', name: 'Fabi' });
    await t.signInWithIdToken({ email: 'fabi@example.com', name: 'Fabi' });

    const rows = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'fabi@example.com'));
    expect(rows).toHaveLength(1);
  });
});

describe('admin inicial', () => {
  it('8. INITIAL_ADMIN_EMAIL semeado: o primeiro login desse e-mail nasce admin', async () => {
    await seedInitialAdmin(t.db, 'Root@Example.com', pino({ level: 'silent' }));

    const login = await t.signInWithIdToken({ email: 'root@example.com', name: 'Root' });
    expect(login.statusCode).toBe(200);
    expect((await userByEmail('root@example.com'))?.role).toBe('admin');
  });
});

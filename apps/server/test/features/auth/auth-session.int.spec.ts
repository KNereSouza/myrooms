import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 3a da spec `auth-integracao.md` (linhas 13 a 18): ciclo de vida da sessão com o resolvedor
 * real: nasce no login, vale nas rotas protegidas, morre no sign-out e na expiração.
 */
let t: TestApp;
const WEB = 'http://localhost:5173';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

const invite = (email: string, role: 'user' | 'admin' = 'user') =>
  t.db.insert(schema.allowedEmails).values({ email, role });

const getSession = (cookie?: string) =>
  t.app.inject({
    method: 'GET',
    url: '/api/auth/get-session',
    ...(cookie ? { headers: { cookie } } : {}),
  });

const asCookie = (cookie: string) => ({ cookie });

describe('13 e 14. get-session', () => {
  it('13. sem cookie devolve 200 com null', async () => {
    const res = await getSession();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toBeNull();
  });

  it('14. com cookie válido devolve a sessão com id, e-mail e role', async () => {
    await invite('qui@example.com');
    const login = await t.signInWithIdToken({ email: 'qui@example.com', name: 'Qui' });

    const res = await getSession(login.cookie);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      user: { email: 'qui@example.com', role: 'user' },
      session: { userId: expect.any(String) },
    });
  });
});

describe('15. cookie adulterado', () => {
  it('é tratado como sem sessão (get-session null e /api/users/me 401)', async () => {
    await invite('rai@example.com');
    const login = await t.signInWithIdToken({ email: 'rai@example.com', name: 'Rai' });
    // Troca o 11º caractere do token por outro **sempre diferente** (um `X` fixo falhava 1 vez em 64,
    // quando o caractere sorteado já era `X`).
    const tampered = login.cookie.replace(
      /(session_token=[^;]{10})([^;])/,
      (_all, head, ch) => `${head}${ch === 'X' ? 'Y' : 'X'}`,
    );
    expect(tampered).not.toBe(login.cookie);

    expect((await getSession(tampered)).json()).toBeNull();
    const me = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: asCookie(tampered),
    });
    expect(me.statusCode).toBe(401);
  });
});

describe('16. resolvedor real nas rotas protegidas', () => {
  it('user acessa /me e é barrado (403) na allowlist; admin acessa as duas', async () => {
    await invite('sol@example.com');
    await invite('tom@example.com', 'admin');
    const user = await t.signInWithIdToken({ email: 'sol@example.com', name: 'Sol' });
    const admin = await t.signInWithIdToken({ email: 'tom@example.com', name: 'Tom' });

    const call = (url: string, cookie: string) =>
      t.app.inject({ method: 'GET', url, headers: asCookie(cookie) });

    expect((await call('/api/users/me', user.cookie)).statusCode).toBe(200);
    expect((await call('/api/admin/allowlist', user.cookie)).statusCode).toBe(403);
    expect((await call('/api/users/me', admin.cookie)).statusCode).toBe(200);
    expect((await call('/api/admin/allowlist', admin.cookie)).statusCode).toBe(200);
  });
});

describe('17. sign-out', () => {
  it('apaga a sessão no banco, limpa o cookie e passa tudo a 401', async () => {
    await invite('uma@example.com');
    const login = await t.signInWithIdToken({ email: 'uma@example.com', name: 'Uma' });
    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, 'uma@example.com'));
    const userId = user?.id ?? '';
    expect(
      await t.db.select().from(schema.sessions).where(eq(schema.sessions.userId, userId)),
    ).toHaveLength(1);

    const out = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie: login.cookie, origin: WEB, 'content-type': 'application/json' },
      payload: {},
    });
    expect(out.statusCode).toBe(200);
    expect(String(out.headers['set-cookie'])).toMatch(/session_token=;.*Max-Age=0/i);

    expect(
      await t.db.select().from(schema.sessions).where(eq(schema.sessions.userId, userId)),
    ).toHaveLength(0);
    expect((await getSession(login.cookie)).json()).toBeNull();
    const me = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: asCookie(login.cookie),
    });
    expect(me.statusCode).toBe(401);
  });
});

describe('18. sessão expirada', () => {
  it('uma sessão vencida no banco deixa de valer (401)', async () => {
    await invite('val@example.com');
    const login = await t.signInWithIdToken({ email: 'val@example.com', name: 'Val' });
    await t.db.update(schema.sessions).set({ expiresAt: new Date(Date.now() - 60_000) });

    const me = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: asCookie(login.cookie),
    });
    expect(me.statusCode).toBe(401);
    expect((await getSession(login.cookie)).json()).toBeNull();
  });
});

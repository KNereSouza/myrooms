import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MOBILE_SCHEME } from '../../../src/features/auth/auth';
import { DESKTOP_SCHEME } from '../../../src/features/auth/desktop-sign-in';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 2c da spec `auth-integracao.md` (linhas 11 e 12): só origens e destinos de retorno
 * confiáveis (web, mobile e desktop) conseguem iniciar o login.
 */
let t: TestApp;
const WEB = 'http://localhost:5173';
const EVIL = 'https://evil.example';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

const invite = (email: string) => t.db.insert(schema.allowedEmails).values({ email, role: 'user' });

const sessionsOf = async (email: string) => {
  const [user] = await t.db.select().from(schema.users).where(eq(schema.users.email, email));
  return user ? t.db.select().from(schema.sessions).where(eq(schema.sessions.userId, user.id)) : [];
};

describe('11. origens e destinos não confiáveis', () => {
  it('callbackURL fora das origens confiáveis é recusado (sem redirecionamento aberto)', async () => {
    await invite('mara@example.com');
    const login = await t.signInWithIdToken({
      email: 'mara@example.com',
      name: 'Mara',
      body: { callbackURL: `${EVIL}/roubo` },
    });

    expect(login.statusCode).toBe(403);
    expect(await sessionsOf('mara@example.com')).toHaveLength(0);
  });

  it('com cookie de sessão, uma Origin estranha é recusada (CSRF)', async () => {
    await invite('nando@example.com');
    const first = await t.signInWithIdToken({ email: 'nando@example.com', name: 'Nando' });

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie: first.cookie, origin: EVIL, 'content-type': 'application/json' },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    // A sessão continua de pé: o ataque não teve efeito.
    expect(await sessionsOf('nando@example.com')).toHaveLength(1);
  });

  // Sem cookie, o Better Auth não valida a Origin. No navegador quem barra é o CORS: o corpo JSON
  // exige preflight, e só as origens configuradas passam por ele.
  it('o preflight de uma origem estranha não é autorizado pelo CORS', async () => {
    const res = await t.app.inject({
      method: 'OPTIONS',
      url: '/api/auth/sign-in/social',
      headers: {
        origin: EVIL,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('o preflight da origem web configurada é autorizado, com credenciais', async () => {
    const res = await t.app.inject({
      method: 'OPTIONS',
      url: '/api/auth/sign-in/social',
      headers: {
        origin: WEB,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(res.headers['access-control-allow-origin']).toBe(WEB);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});

describe('12. mobile e desktop são origens confiáveis', () => {
  it.each([
    ['mobile', MOBILE_SCHEME, `${MOBILE_SCHEME}auth`],
    ['desktop', `${DESKTOP_SCHEME}:/`, `${DESKTOP_SCHEME}:/callback`],
  ])('%s: Origin e callbackURL próprios são aceitos', async (nome, origin, callbackURL) => {
    const email = `${nome}@example.com`;
    await invite(email);

    const login = await t.signInWithIdToken({
      email,
      name: nome,
      headers: { origin },
      body: { callbackURL },
    });
    expect(login.statusCode).toBe(200);
    expect(await sessionsOf(email)).toHaveLength(1);
  });
});

describe('a origem web configurada continua aceita', () => {
  it('login normal da web', async () => {
    await invite('pedro@example.com');
    const login = await t.signInWithIdToken({
      email: 'pedro@example.com',
      name: 'Pedro',
      headers: { origin: WEB },
      body: { callbackURL: `${WEB}/` },
    });
    expect(login.statusCode).toBe(200);
  });
});

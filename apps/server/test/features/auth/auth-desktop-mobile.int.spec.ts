import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DESKTOP_CLIENT_ID, DESKTOP_SCHEME } from '../../../src/features/auth/desktop-sign-in';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 4b da spec `auth-integracao.md`: troca do código de uso único do desktop por sessão (PKCE) e
 * a origem do mobile (`expo-origin`), com Better Auth real.
 */
let t: TestApp;
const DESKTOP_ORIGIN = `${DESKTOP_SCHEME}:/`;
/** Nome do campo no protocolo do plugin Electron (snake_case, não nosso). */
const CODE_FIELD = 'electron_authorization_code';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

const invite = (email: string) => t.db.insert(schema.allowedEmails).values({ email, role: 'user' });

/** PKCE S256: `base64url(sha256(verifier))`. */
const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/** Login iniciado pelo desktop: devolve o código de uso único e o que o app guardaria. */
async function desktopLogin(email: string) {
  await invite(email);
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(8).toString('hex');
  const login = await t.signInWithIdToken({
    email,
    name: email,
    headers: { origin: DESKTOP_ORIGIN },
    query: `?client_id=${DESKTOP_CLIENT_ID}&state=${state}&code_challenge=${challengeOf(verifier)}&code_challenge_method=S256`,
  });
  const code = (login.body as Record<string, string | undefined>)[CODE_FIELD];
  return { login, code: code ?? '', verifier, state };
}

const exchange = (input: { token: string; state: string; codeVerifier: string }) =>
  t.app.inject({
    method: 'POST',
    url: '/api/auth/electron/token',
    headers: { origin: DESKTOP_ORIGIN, 'content-type': 'application/json' },
    // `code_verifier` é o nome do campo no protocolo do plugin (snake_case, não nosso).
    payload: Object.fromEntries([
      ['token', input.token],
      ['state', input.state],
      ['code_verifier', input.codeVerifier],
    ]),
  });

describe('27. troca do código do desktop por sessão (PKCE)', () => {
  it('o login do desktop devolve um código de uso único', async () => {
    const { login, code } = await desktopLogin('dora@example.com');
    expect(login.statusCode).toBe(200);
    expect(code).not.toBe('');
  });

  it('código + state + verifier corretos: devolve sessão, usuário e cookie válidos', async () => {
    const { code, verifier, state } = await desktopLogin('edna@example.com');

    const res = await exchange({ token: code, state, codeVerifier: verifier });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ user: { email: 'edna@example.com' } });
    expect(res.json<{ token: string }>().token).toBeTruthy();

    const cookie = res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const me = await t.app.inject({ method: 'GET', url: '/api/users/me', headers: { cookie } });
    expect(me.statusCode).toBe(200);
  });

  it('o mesmo código não vale duas vezes', async () => {
    const { code, verifier, state } = await desktopLogin('fabio@example.com');
    expect((await exchange({ token: code, state, codeVerifier: verifier })).statusCode).toBe(200);

    const again = await exchange({ token: code, state, codeVerifier: verifier });
    expect(again.statusCode).toBe(404);
  });

  it('verifier errado é recusado (400) e queima o código', async () => {
    const { code, verifier, state } = await desktopLogin('gael@example.com');

    const wrong = await exchange({ token: code, state, codeVerifier: 'verifier-errado' });
    expect(wrong.statusCode).toBe(400);

    // Mesmo com o verifier certo agora: o código já foi consumido na tentativa errada.
    const retry = await exchange({ token: code, state, codeVerifier: verifier });
    expect(retry.statusCode).toBe(404);
  });

  it('state diferente do usado no login é recusado (400)', async () => {
    const { code, verifier } = await desktopLogin('hana@example.com');
    const res = await exchange({ token: code, state: 'outro-state', codeVerifier: verifier });
    expect(res.statusCode).toBe(400);
  });

  it('código vencido é recusado (404)', async () => {
    const { code, verifier, state } = await desktopLogin('ivo@example.com');
    await t.db
      .update(schema.verifications)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(schema.verifications.identifier, `electron:${code}`));

    const res = await exchange({ token: code, state, codeVerifier: verifier });
    expect(res.statusCode).toBe(404);
  });

  it('código cuja sessão de origem foi encerrada é recusado (404)', async () => {
    const { code, verifier, state } = await desktopLogin('jade@example.com');
    await t.db.delete(schema.sessions);

    const res = await exchange({ token: code, state, codeVerifier: verifier });
    expect(res.statusCode).toBe(404);
  });

  it('código inventado é recusado (404)', async () => {
    const res = await exchange({ token: 'nao-existe', state: 's', codeVerifier: 'v' });
    expect(res.statusCode).toBe(404);
  });
});

describe('28. mobile: expo-origin vira a Origin da requisição', () => {
  const signOut = (headers: Record<string, string>) =>
    t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { 'content-type': 'application/json', ...headers },
      payload: {},
    });

  it('sem Origin, o expo-origin do app (myrooms://) é aceito', async () => {
    await invite('kai@example.com');
    const login = await t.signInWithIdToken({ email: 'kai@example.com', name: 'Kai' });

    const res = await signOut({ cookie: login.cookie, 'expo-origin': 'myrooms://' });
    expect(res.statusCode).toBe(200);
  });

  it('um expo-origin estranho não passa pela checagem de origem (403)', async () => {
    await invite('lara@example.com');
    const login = await t.signInWithIdToken({ email: 'lara@example.com', name: 'Lara' });

    const res = await signOut({ cookie: login.cookie, 'expo-origin': 'https://evil.example' });
    expect(res.statusCode).toBe(403);
  });
});

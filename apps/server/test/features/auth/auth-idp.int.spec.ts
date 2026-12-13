import { createHash } from 'node:crypto';
import { signInErrorMessage } from '@myrooms/shared-types';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DESKTOP_CLIENT_ID,
  DESKTOP_RETURN_PATH,
  DESKTOP_SCHEME,
} from '../../../src/features/auth/desktop-sign-in';
import { schema } from '../../../src/shared/db/index';
import { fakeGithub } from '../../support/fake-github';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 5b da spec `auth-integracao.md`: o fluxo OAuth de redirect completo (state, callback,
 * `?error=`), com um GitHub falso (só as chamadas de rede ao provedor são simuladas). Cobre a
 * linha 7 (vínculo Google/GitHub), o retorno do desktop e o `?cookie=` do mobile.
 */
let t: TestApp;
const gh = fakeGithub();
const WEB = 'http://localhost:5173';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(async () => {
  gh.restore();
  await t.close();
});

const invite = (email: string) => t.db.insert(schema.allowedEmails).values({ email, role: 'user' });

const usersWith = (email: string) =>
  t.db.select().from(schema.users).where(eq(schema.users.email, email));

const providersOf = async (userId: string) =>
  (await t.db.select().from(schema.accounts).where(eq(schema.accounts.userId, userId)))
    .map((a) => a.providerId)
    .sort();

describe('login pelo GitHub (redirect completo)', () => {
  it('e-mail convidado: cria a conta e volta ao callbackURL com sessão', async () => {
    await invite('ana@example.com');
    gh.as({ id: 101, email: 'ana@example.com', name: 'Ana' });

    const res = await t.signInWithGithub({ callbackURL: `${WEB}/depois` });
    expect(res.callbackStatus).toBe(302);
    expect(res.location).toBe(`${WEB}/depois`);

    const me = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: { cookie: res.cookie },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ email: 'ana@example.com', role: 'user' });
  });

  it('e-mail fora da allowlist: volta com ?error=unable_to_create_user e nada é criado', async () => {
    gh.as({ id: 102, email: 'intruso@example.com', name: 'X' });

    const res = await t.signInWithGithub({ callbackURL: `${WEB}/depois` });
    expect(res.callbackStatus).toBe(302);
    const error = new URL(res.location).searchParams.get('error');
    expect(error).toBe('unable_to_create_user');
    // Contrato com os clientes: a mensagem mostrada ao usuário.
    expect(signInErrorMessage(error ?? '')).toMatch(/não foi convidado/);

    expect(await usersWith('intruso@example.com')).toHaveLength(0);
    expect(res.cookie).not.toMatch(/session_token=/);
  });

  it('7. mesmo e-mail por Google e GitHub: uma conta só, com os dois provedores vinculados', async () => {
    await invite('bia@example.com');
    const google = await t.signInWithIdToken({ email: 'bia@example.com', name: 'Bia' });
    expect(google.statusCode).toBe(200);
    const [first] = await usersWith('bia@example.com');

    gh.as({ id: 103, email: 'bia@example.com', name: 'Bia' });
    const res = await t.signInWithGithub({ callbackURL: `${WEB}/` });
    expect(res.location).toBe(`${WEB}/`);

    const rows = await usersWith('bia@example.com');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(first?.id);
    expect(await providersOf(first?.id ?? '')).toEqual(['github', 'google']);
  });

  it('state adulterado no callback é recusado e não abre sessão', async () => {
    await invite('caio@example.com');
    gh.as({ id: 104, email: 'caio@example.com', name: 'Caio' });

    const res = await t.signInWithGithub({ callbackURL: `${WEB}/`, tamperState: true });
    expect(res.callbackStatus).toBe(302);
    expect(new URL(res.location, WEB).searchParams.get('error')).toBeTruthy();
    expect(res.cookie).not.toMatch(/session_token=/);
    expect(await usersWith('caio@example.com')).toHaveLength(0);
  });
});

describe('retorno do desktop, de ponta a ponta (ADR 008)', () => {
  it('login com client_id=electron volta à página de retorno e o código vira sessão', async () => {
    await invite('dani@example.com');
    gh.as({ id: 105, email: 'dani@example.com', name: 'Dani' });
    const verifier = 'v'.repeat(43);
    const state = 'estado-do-app';

    const res = await t.signInWithGithub({
      callbackURL: 'dev.myrooms.desktop:/qualquer',
      query: `?client_id=${DESKTOP_CLIENT_ID}&state=${state}&code_challenge=${createHash('sha256').update(verifier).digest('base64url')}&code_challenge_method=S256`,
      origin: `${DESKTOP_SCHEME}:/`,
    });
    expect(res.location).toBe(`http://localhost:3000${DESKTOP_RETURN_PATH}`);

    // A página lê o código deste cookie (o plugin Electron o deixa legível por script).
    const raw = res.setCookies.find((c) => c.startsWith('better-auth.electron='));
    expect(raw).toBeDefined();
    const { identifier } = JSON.parse(
      Buffer.from(
        decodeURIComponent(String(raw).split(';')[0]?.split('=')[1] ?? ''),
        'base64url',
      ).toString(),
    ) as { identifier: string };

    const token = await t.app.inject({
      method: 'POST',
      url: '/api/auth/electron/token',
      headers: { origin: `${DESKTOP_SCHEME}:/`, 'content-type': 'application/json' },
      // `code_verifier` é o nome do campo no protocolo do plugin (snake_case, não nosso).
      payload: Object.fromEntries([
        ['token', identifier],
        ['state', state],
        ['code_verifier', verifier],
      ]),
    });
    expect(token.statusCode).toBe(200);
    expect(token.json()).toMatchObject({ user: { email: 'dani@example.com' } });
  });
});

describe('28. mobile: retorno por esquema próprio', () => {
  it('o callback para myrooms:// leva o cookie de sessão na URL (?cookie=)', async () => {
    await invite('edu@example.com');
    gh.as({ id: 106, email: 'edu@example.com', name: 'Edu' });

    const res = await t.signInWithGithub({
      callbackURL: 'myrooms://auth',
      origin: 'myrooms://',
    });
    expect(res.location.startsWith('myrooms://auth')).toBe(true);
    const cookie = new URL(res.location).searchParams.get('cookie');
    expect(cookie).toMatch(/session_token=/);
  });
});

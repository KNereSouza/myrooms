import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DESKTOP_CLIENT_ID, DESKTOP_RETURN_PATH } from '../../../src/features/auth/desktop-sign-in';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 4a da spec `auth-integracao.md`: o adaptador HTTP e o retorno do desktop, com o Better Auth
 * real. Linhas 23 (redirect real), 25 e 26.
 */
let t: TestApp;
const BASE = 'http://localhost:3000';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

describe('23. redirect real do callback OAuth', () => {
  it('um erro do provedor volta como 302 com o erro na URL', async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/auth/callback/google?error=access_denied&state=qualquer',
    });
    expect(res.statusCode).toBe(302);
    expect(String(res.headers.location)).toMatch(/error=/);
  });
});

describe('25. limite de corpo', () => {
  it('corpo acima de 1 MiB é recusado com 413', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/social',
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      payload: JSON.stringify({ provider: 'google', padding: 'x'.repeat(1024 * 1024 + 1) }),
    });
    expect(res.statusCode).toBe(413);
  });
});

describe('26. retorno do login do desktop', () => {
  async function startSocialLogin(query: string, callbackURL: string) {
    const res = await t.app.inject({
      method: 'POST',
      url: `/api/auth/sign-in/social${query}`,
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      payload: { provider: 'google', callbackURL },
    });
    const rows = await t.db.select().from(schema.verifications);
    return { res, states: rows.map((r) => r.value) };
  }

  it('com client_id=electron, o destino gravado é a página de retorno do desktop', async () => {
    const { res, states } = await startSocialLogin(
      `?client_id=${DESKTOP_CLIENT_ID}&state=s1&code_challenge=c1&code_challenge_method=plain`,
      'http://localhost:5173/',
    );
    expect(res.statusCode).toBe(200);
    expect(states.join('\n')).toContain(`${BASE}${DESKTOP_RETURN_PATH}`);
    expect(states.join('\n')).not.toContain('http://localhost:5173/');
  });

  it('sem client_id, o callbackURL pedido é mantido', async () => {
    const { res, states } = await startSocialLogin('', 'http://localhost:5173/depois');
    expect(res.statusCode).toBe(200);
    expect(states.join('\n')).toContain('http://localhost:5173/depois');
  });
});

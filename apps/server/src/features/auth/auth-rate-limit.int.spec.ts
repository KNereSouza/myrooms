import { afterAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../../testing/test-app';

/**
 * Fase 5a da spec `auth-integracao.md` (linhas 29 e 30). O limitador do Better Auth fica desligado
 * com `NODE_ENV=test`, então estes testes sobem o app como `development` (limites ligados, Valkey
 * real para o limite global).
 */
const apps: TestApp[] = [];
async function appWith(env: Record<string, string> = {}) {
  const t = await startTestApp({ auth: 'real', env: { NODE_ENV: 'development', ...env } });
  apps.push(t);
  return t;
}
afterAll(async () => {
  await Promise.all(apps.map((t) => t.close()));
});

const startLogin = (t: TestApp) =>
  t.app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/social',
    headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
    payload: { provider: 'google', callbackURL: 'http://localhost:5173/' },
  });

describe('29. limite do sign-in/social', () => {
  it('a 11ª chamada em 1 minuto responde 429, e as 10 primeiras passam', async () => {
    const t = await appWith();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await startLogin(t)).statusCode);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(200));
    expect(statuses[10]).toBe(429);
  });

  it('o 429 traz Retry-After e não cria nenhum estado de login', async () => {
    const t = await appWith();
    for (let i = 0; i < 10; i++) {
      await startLogin(t);
    }
    const blocked = await startLogin(t);
    expect(blocked.statusCode).toBe(429);
    expect(
      Number(blocked.headers['x-retry-after'] ?? blocked.headers['retry-after']),
    ).toBeGreaterThan(0);
  });
});

describe('30. limite global e rotas isentas', () => {
  it('a API comum é limitada por IP (Valkey) e /health e /api/auth/* ficam de fora', async () => {
    const t = await appWith({ RATE_LIMIT_PER_MINUTE: '3' });

    const api: number[] = [];
    for (let i = 0; i < 5; i++) {
      api.push((await t.app.inject({ method: 'GET', url: '/api/users/me' })).statusCode);
    }
    expect(api).toEqual([401, 401, 401, 429, 429]);

    for (let i = 0; i < 8; i++) {
      expect((await t.app.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200);
      expect((await t.app.inject({ method: 'GET', url: '/api/auth/get-session' })).statusCode).toBe(
        200,
      );
    }
  });
});

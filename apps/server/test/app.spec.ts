import { NATIVE_WS_ORIGIN } from '@myrooms/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { AuthSession } from '../src/features/auth/index';
import { createDb } from '../src/shared/db/index';
import { loadEnv } from '../src/shared/env';
import { createKv } from '../src/shared/kv/index';
import type { SessionResolver } from '../src/shared/middleware/index';
import { isAllowedWsOrigin } from '../src/shared/ws/index';

const env = loadEnv({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  CORS_ORIGINS: 'http://localhost:5173',
  // Pool e cliente Valkey são preguiçosos: nada conecta enquanto nenhuma rota usar o banco.
  DATABASE_URL: 'postgres://u:p@127.0.0.1:1/db',
  VALKEY_URL: 'redis://127.0.0.1:1',
  BETTER_AUTH_URL: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  LIVEKIT_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'y'.repeat(32),
  S3_BUCKET_NAME: 'bucket',
  S3_ACCESS_KEY_ID: 'a',
  S3_SECRET_ACCESS_KEY: 'b',
});

/**
 * Sessão falsa controlada pelo cabeçalho `x-test-user`: `<id>` = usuário comum,
 * `banned:<id>` = banido, `admin:<id>` = admin.
 */
const fakeSessions: SessionResolver = (headers) => {
  const user = headers.get('x-test-user');
  if (!user) {
    return Promise.resolve(null);
  }
  const banned = user.startsWith('banned:');
  const role = user.startsWith('admin:') ? 'admin' : 'user';
  // Só os campos usados pelos guards; o tipo completo vem do Better Auth.
  const session = {
    user: { id: user, email: `${user}@example.com`, role, banned },
    session: { id: 's1' },
  } as unknown as AuthSession;
  return Promise.resolve(session);
};

const { db, pool } = createDb(env.DATABASE_URL);
const kv = createKv(env.VALKEY_URL);
const app = await buildApp({ env, db, kv, logger: false, resolveSession: fakeSessions });

beforeAll(() => app.ready());
afterAll(async () => {
  await app.close();
  await pool.end();
  kv.disconnect();
});

describe('http', () => {
  it('GET /health responde com cabeçalhos de segurança', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('rota inexistente usa o formato de erro padrão', async () => {
    const res = await app.inject({ method: 'GET', url: '/nao-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('CORS não libera origem fora da lista', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/users/me/keys',
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' },
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('GET /api/users/me', () => {
  it('exige sessão (401)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/users/me' });
    expect(res.statusCode).toBe(401);
  });
});

describe('POST /api/users/me/keys', () => {
  const keys = {
    publicKey: 'cHVi',
    encryptedPrivateKey: 'cHJpdg==',
    keySalt: 'c2FsdA==',
    keyParams: 'pbkdf2-sha256$600000',
  };

  it('exige sessão (401)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/users/me/keys', payload: keys });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: { code: 'UNAUTHORIZED', message: 'UNAUTHORIZED' } });
  });

  it('recusa usuário banido (403)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers: { 'x-test-user': 'banned:u1' },
      payload: keys,
    });
    expect(res.statusCode).toBe(403);
  });

  it('valida o corpo antes de tocar no banco (400)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers: { 'x-test-user': 'u1' },
      payload: { publicKey: 'x' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('confere as regras do protocolo antes de tocar no banco (400 INVALID_KEYS)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers: { 'x-test-user': 'u1' },
      payload: keys,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'INVALID_KEYS' } });
  });
});

describe('GET /auth/desktop (retorno do SSO do desktop)', () => {
  it('serve a página com CSP do helmet e sem cache', async () => {
    const res = await app.inject({ method: 'GET', url: '/auth/desktop' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
  });

  it('com ?error= mostra a mensagem, sem script', async () => {
    const res = await app.inject({ method: 'GET', url: '/auth/desktop?error=access_denied' });
    expect(res.body).toContain('login cancelado.');
    expect(res.body).not.toContain('<script');
  });

  it('serve o script como JavaScript', async () => {
    const res = await app.inject({ method: 'GET', url: '/auth/desktop.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/javascript');
  });
});

describe('ws: origem do handshake (CSWSH)', () => {
  const allowed = ['http://localhost:5173'];

  it('aceita origem da lista e clientes nativos sem Origin', () => {
    expect(isAllowedWsOrigin('http://localhost:5173', allowed)).toBe(true);
    expect(isAllowedWsOrigin(undefined, allowed)).toBe(true);
  });

  it('aceita a origem declarada pelo app nativo (o React Native sempre envia uma Origin)', () => {
    expect(isAllowedWsOrigin(NATIVE_WS_ORIGIN, allowed)).toBe(true);
  });

  it('recusa origem de outro site', () => {
    expect(isAllowedWsOrigin('https://evil.example', allowed)).toBe(false);
    expect(isAllowedWsOrigin('null', allowed)).toBe(false);
  });
});

describe('/api/admin/allowlist', () => {
  it('exige sessão (401)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/allowlist' });
    expect(res.statusCode).toBe(401);
  });

  it('recusa usuário comum (403) em todos os métodos', async () => {
    const headers = { 'x-test-user': 'u1' };
    for (const [method, url] of [
      ['GET', '/api/admin/allowlist'],
      ['POST', '/api/admin/allowlist'],
      ['DELETE', '/api/admin/allowlist/00000000-0000-4000-8000-000000000001'],
    ] as const) {
      const res = await app.inject({ method, url, headers, payload: { email: 'a@b.com' } });
      expect(res.statusCode, `${method} ${url}`).toBe(403);
    }
  });

  it('admin: valida o corpo antes de tocar no banco (400)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/allowlist',
      headers: { 'x-test-user': 'admin:a1' },
      payload: { email: 'nao-e-email' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('admin: id inválido no DELETE é 404', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/admin/allowlist/xyz',
      headers: { 'x-test-user': 'admin:a1' },
    });
    expect(res.statusCode).toBe(404);
  });
});

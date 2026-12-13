import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import type { Auth } from '../../../src/features/auth/auth';
import { authRoutes } from '../../../src/features/auth/routes';

/**
 * Adaptador Fastify ⇄ Fetch (`authRoutes`), com um Better Auth falso: só o que o adaptador faz
 * (cookies, status, cabeçalhos, corpo, métodos). Spec `auth-integracao.md`, linhas 22 a 24.
 */
function appWith(handler: (request: Request) => Promise<Response>, trustProxy = false) {
  const app = Fastify({ logger: false, trustProxy });
  void app.register(authRoutes, {
    auth: { handler } as unknown as Auth,
    baseUrl: 'http://localhost:3000',
  });
  return app;
}

describe('authRoutes (adaptador)', () => {
  it('22. repassa todos os Set-Cookie, sem perder nenhum', async () => {
    const app = appWith(() => {
      const headers = new Headers();
      headers.append('set-cookie', 'a=1; Path=/; HttpOnly');
      headers.append('set-cookie', 'b=2; Path=/; HttpOnly');
      return Promise.resolve(new Response('{}', { status: 200, headers }));
    });
    const res = await app.inject({ method: 'GET', url: '/api/auth/qualquer' });

    expect(res.headers['set-cookie']).toEqual(['a=1; Path=/; HttpOnly', 'b=2; Path=/; HttpOnly']);
  });

  it('23. preserva status 302, location e corpo vazio', async () => {
    const app = appWith(() =>
      Promise.resolve(
        new Response(null, { status: 302, headers: { location: 'myrooms://auth?ok=1' } }),
      ),
    );
    const res = await app.inject({ method: 'GET', url: '/api/auth/callback/google' });

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('myrooms://auth?ok=1');
    expect(res.body).toBe('');
  });

  it('repassa método, URL com query, cabeçalhos e corpo JSON ao Better Auth', async () => {
    let seen: { method: string; url: string; cookie: string | null; body: string } | null = null;
    const app = appWith(async (request) => {
      seen = {
        method: request.method,
        url: request.url,
        cookie: request.headers.get('cookie'),
        body: await request.text(),
      };
      return new Response('{"ok":true}', {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out?x=1',
      headers: { cookie: 'c=1', 'content-type': 'application/json' },
      payload: { a: 1 },
    });

    expect(seen).toEqual({
      method: 'POST',
      url: 'http://localhost:3000/api/auth/sign-out?x=1',
      cookie: 'c=1',
      body: '{"a":1}',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({ ok: true });
  });

  it.each(['PUT', 'DELETE', 'PATCH'] as const)(
    '24. %s em /api/auth/* responde 404',
    async (method) => {
      const app = appWith(() => Promise.resolve(new Response('{}')));
      const res = await app.inject({ method, url: '/api/auth/get-session' });

      expect(res.statusCode).toBe(404);
    },
  );
});

/**
 * O Better Auth lê o IP da sessão de `X-Forwarded-For` por padrão. O adaptador entrega a ele o IP
 * que o Fastify resolveu (respeitando `TRUST_PROXY`), então um cliente não forja o IP que aparece
 * na lista de sessões. Spec `navegacao.md`, linha 8.
 */
describe('authRoutes: IP repassado ao Better Auth', () => {
  const captureForwarded = () => {
    const seen: Array<string | null> = [];
    const app = appWith((request) => {
      seen.push(request.headers.get('x-forwarded-for'));
      return Promise.resolve(new Response('{}'));
    });
    return { app, seen };
  };

  it('8. sem proxy confiável, um X-Forwarded-For forjado é trocado pelo IP da conexão', async () => {
    const { app, seen } = captureForwarded();

    await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      remoteAddress: '198.51.100.9',
      headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' },
    });

    expect(seen).toEqual(['198.51.100.9']);
  });

  it('8b. sem o cabeçalho, entrega mesmo assim o IP da conexão (senão o IP ficaria vazio)', async () => {
    const { app, seen } = captureForwarded();

    await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      remoteAddress: '198.51.100.9',
    });

    expect(seen).toEqual(['198.51.100.9']);
  });

  it('8c. com proxy confiável, vale o IP do cliente que o proxy informou', async () => {
    const seen: Array<string | null> = [];
    const app = appWith((request) => {
      seen.push(request.headers.get('x-forwarded-for'));
      return Promise.resolve(new Response('{}'));
    }, true);

    await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      remoteAddress: '10.0.0.1',
      headers: { 'x-forwarded-for': '203.0.113.7' },
    });

    expect(seen).toEqual(['203.0.113.7']);
  });
});

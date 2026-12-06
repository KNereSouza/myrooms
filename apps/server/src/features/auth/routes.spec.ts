import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import type { Auth } from './auth';
import { authRoutes } from './routes';

/**
 * Adaptador Fastify ⇄ Fetch (`authRoutes`), com um Better Auth falso: só o que o adaptador faz
 * (cookies, status, cabeçalhos, corpo, métodos). Spec `auth-integracao.md`, linhas 22 a 24.
 */
function appWith(handler: (request: Request) => Promise<Response>) {
  const app = Fastify({ logger: false });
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

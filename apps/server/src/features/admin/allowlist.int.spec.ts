import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../../testing/test-app';

/**
 * Integração da allowlist: rotas reais + Fastify + Drizzle + Postgres (testcontainers) com as
 * migrations do projeto. Só a sessão é simulada (não há SSO em teste). Contrato em `api.md`.
 */
let t: TestApp;
const admin = { id: '00000000-0000-4000-8000-000000000001', email: 'admin@example.com' };

beforeAll(async () => {
  t = await startTestApp();
  await t.seedUser({ ...admin, role: 'admin' });
});
afterAll(() => t.close());

describe('GET /api/admin/allowlist', () => {
  it('recusa sem sessão (401) e sem role admin (403)', async () => {
    const anon = await t.app.inject({ method: 'GET', url: '/api/admin/allowlist' });
    expect(anon.statusCode).toBe(401);

    const common = await t.app.inject({
      method: 'GET',
      url: '/api/admin/allowlist',
      headers: t.as({ id: 'u1', email: 'u1@example.com', role: 'user' }),
    });
    expect(common.statusCode).toBe(403);
  });
});

describe('POST/GET/DELETE /api/admin/allowlist', () => {
  it('convida, lista (mais recentes primeiro), recusa duplicado e remove', async () => {
    const headers = t.as({ ...admin, role: 'admin' });

    const first = await t.app.inject({
      method: 'POST',
      url: '/api/admin/allowlist',
      headers,
      payload: { email: '  Ana@Example.com ', role: 'user' },
    });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ email: 'ana@example.com', role: 'user' });

    const second = await t.app.inject({
      method: 'POST',
      url: '/api/admin/allowlist',
      headers,
      payload: { email: 'bia@example.com', role: 'user' },
    });
    expect(second.statusCode).toBe(201);

    const duplicate = await t.app.inject({
      method: 'POST',
      url: '/api/admin/allowlist',
      headers,
      payload: { email: 'ana@example.com', role: 'user' },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toMatchObject({ error: { code: 'EMAIL_ALREADY_ALLOWED' } });

    const list = await t.app.inject({ method: 'GET', url: '/api/admin/allowlist', headers });
    expect(list.json<Array<{ email: string }>>().map((e) => e.email)).toEqual([
      'bia@example.com',
      'ana@example.com',
    ]);

    const removed = await t.app.inject({
      method: 'DELETE',
      url: `/api/admin/allowlist/${first.json<{ id: string }>().id}`,
      headers,
    });
    expect(removed.statusCode).toBe(204);

    const after = await t.app.inject({ method: 'GET', url: '/api/admin/allowlist', headers });
    expect(after.json<Array<{ email: string }>>().map((e) => e.email)).toEqual(['bia@example.com']);
  });

  it('rejeita corpo inválido (400) e id inexistente (404)', async () => {
    const headers = t.as({ ...admin, role: 'admin' });

    const invalid = await t.app.inject({
      method: 'POST',
      url: '/api/admin/allowlist',
      headers,
      payload: { email: 'não-é-email', role: 'user' },
    });
    expect(invalid.statusCode).toBe(400);

    const missing = await t.app.inject({
      method: 'DELETE',
      url: '/api/admin/allowlist/00000000-0000-4000-8000-0000000000ff',
      headers,
    });
    expect(missing.statusCode).toBe(404);
  });

  it('não deixa o admin remover o próprio e-mail (409)', async () => {
    const headers = t.as({ ...admin, role: 'admin' });
    const own = await t.app.inject({
      method: 'POST',
      url: '/api/admin/allowlist',
      headers,
      payload: { email: admin.email, role: 'admin' },
    });
    const res = await t.app.inject({
      method: 'DELETE',
      url: `/api/admin/allowlist/${own.json<{ id: string }>().id}`,
      headers,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'CANNOT_REMOVE_SELF' } });
  });
});

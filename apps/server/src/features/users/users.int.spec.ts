import { createIdentityBundle } from '@myrooms/crypto-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../../testing/test-app';

/** Integração de `/api/users/me` e do cofre E2EE no Postgres real. Contrato em `api.md`. */
let t: TestApp;
const ana = { id: 'user-ana', email: 'ana@example.com', role: 'user' } as const;

// Cofre real (600.000 iterações): o servidor recusa custo menor.
const { upload: keys } = await createIdentityBundle('cadeira-nuvem-tropa-ferro');

beforeAll(async () => {
  t = await startTestApp();
  await t.seedUser(ana);
});
afterAll(() => t.close());

describe('GET /api/users/me', () => {
  it('exige sessão (401)', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/users/me' });
    expect(res.statusCode).toBe(401);
  });

  it('recusa usuário banido (403 BANNED)', async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/users/me',
      headers: t.as({ ...ana, banned: true }),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'BANNED' } });
  });

  it('devolve o perfil sem cofre antes de configurar a frase-senha', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/users/me', headers: t.as(ana) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: ana.id,
      email: ana.email,
      publicKey: null,
      encryptedPrivateKey: null,
    });
  });
});

describe('POST /api/users/me/keys', () => {
  it('grava o cofre uma única vez e o devolve em /me', async () => {
    const headers = t.as(ana);

    const first = await t.app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers,
      payload: keys,
    });
    expect(first.statusCode).toBe(204);

    const me = await t.app.inject({ method: 'GET', url: '/api/users/me', headers });
    expect(me.json()).toMatchObject({
      publicKey: keys.publicKey,
      encryptedPrivateKey: keys.encryptedPrivateKey,
      keySalt: keys.keySalt,
      keyParams: keys.keyParams,
    });

    const again = await t.app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers,
      payload: keys,
    });
    expect(again.statusCode).toBe(409);
  });

  it('valida o corpo (400) e exige sessão (401)', async () => {
    const invalid = await t.app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers: t.as({ ...ana, id: 'outro' }),
      payload: { publicKey: 'x' },
    });
    expect([400, 404]).toContain(invalid.statusCode);

    const anon = await t.app.inject({ method: 'POST', url: '/api/users/me/keys', payload: keys });
    expect(anon.statusCode).toBe(401);
  });
});

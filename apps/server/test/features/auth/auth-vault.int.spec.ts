import { createIdentityBundle } from '@myrooms/crypto-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 2b da spec `auth-integracao.md` (linha 10): o cofre E2EE só sai por `GET /api/users/me`.
 * Nenhuma resposta do Better Auth (sessão, login) pode devolver `encryptedPrivateKey`, `keySalt` ou
 * `keyParams`; a chave pública pode.
 */
let t: TestApp;

// Cofre real (600.000 iterações): o servidor recusa custo menor.
const { upload: keys } = await createIdentityBundle('cadeira-nuvem-tropa-ferro');
const VAULT_FIELDS = ['encryptedPrivateKey', 'keySalt', 'keyParams'] as const;

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
  await t.db.insert(schema.allowedEmails).values({ email: 'lia@example.com', role: 'user' });
});
afterAll(() => t.close());

async function loginWithVault() {
  const login = await t.signInWithIdToken({ email: 'lia@example.com', name: 'Lia' });
  const saved = await t.app.inject({
    method: 'POST',
    url: '/api/users/me/keys',
    headers: { cookie: login.cookie },
    payload: keys,
  });
  // 204 na primeira vez; 409 nas seguintes (o cofre já existe): ambos deixam o cofre gravado.
  expect([204, 409]).toContain(saved.statusCode);
  return login.cookie;
}

describe('10. o cofre não vaza pelas respostas do Better Auth', () => {
  it('GET /api/users/me devolve o cofre (a única rota que devolve)', async () => {
    const cookie = await loginWithVault();
    const res = await t.app.inject({ method: 'GET', url: '/api/users/me', headers: { cookie } });
    expect(res.json()).toMatchObject({
      publicKey: keys.publicKey,
      encryptedPrivateKey: keys.encryptedPrivateKey,
      keySalt: keys.keySalt,
      keyParams: keys.keyParams,
    });
  });

  it('GET /api/auth/get-session devolve a chave pública, sem nenhum campo do cofre', async () => {
    const cookie = await loginWithVault();
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    });

    expect(res.statusCode).toBe(200);
    const { user } = res.json<{ user: Record<string, unknown> }>();
    expect(user.publicKey).toBe(keys.publicKey);
    for (const field of VAULT_FIELDS) {
      expect(user).not.toHaveProperty(field);
    }
    for (const field of VAULT_FIELDS) {
      expect(res.body).not.toContain(String(keys[field]));
    }
  });

  it('um novo login (conta com cofre) também não devolve o cofre', async () => {
    await loginWithVault();
    const again = await t.signInWithIdToken({ email: 'lia@example.com', name: 'Lia' });

    expect(again.statusCode).toBe(200);
    for (const field of VAULT_FIELDS) {
      expect(JSON.stringify(again.body)).not.toContain(String(keys[field]));
    }
  });
});

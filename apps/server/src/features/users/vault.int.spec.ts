import { changePassphrase, createIdentityBundle, unlockIdentity } from '@myrooms/crypto-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../../testing/test-app';

/**
 * Spec `navegacao.md`, linhas 18 a 24: `PUT /api/users/me/vault` (troca da frase-senha). O cofre é
 * criado e trocado com o `@myrooms/crypto-core` de verdade (600.000 iterações), como o cliente faz.
 */
let t: TestApp;
const OLD = 'cadeira-nuvem-tropa-ferro';
const NEW = 'barco-lanterna-vento-serra';

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());

let counter = 0;
/** Usuário novo com cofre gravado (ou sem ele). */
async function setupUser(withKeys = true) {
  counter++;
  const user = { id: `user-${counter}`, email: `u${counter}@example.com`, role: 'user' } as const;
  await t.seedUser(user);
  const headers = t.as(user);
  const bundle = await createIdentityBundle(OLD);
  if (withKeys) {
    await t.app.inject({
      method: 'POST',
      url: '/api/users/me/keys',
      headers,
      payload: bundle.upload,
    });
  }
  return { user, headers, vault: bundle.upload };
}

const put = (headers: Record<string, string>, payload: unknown) =>
  t.app.inject({ method: 'PUT', url: '/api/users/me/vault', headers, payload: payload as object });

const me = async (headers: Record<string, string>) =>
  (await t.app.inject({ method: 'GET', url: '/api/users/me', headers })).json() as {
    publicKey: string;
    encryptedPrivateKey: string;
    keySalt: string;
    keyParams: string;
  };

describe('PUT /api/users/me/vault', () => {
  it('18. grava o cofre novo; /me o devolve e a chave pública não muda', async () => {
    const { headers, vault } = await setupUser();
    const next = await changePassphrase({ current: OLD, next: NEW, vault });

    const res = await put(headers, next);

    expect(res.statusCode).toBe(204);
    const after = await me(headers);
    expect(after.publicKey).toBe(vault.publicKey);
    expect(after.encryptedPrivateKey).toBe(next.encryptedPrivateKey);
    expect(after.keySalt).toBe(next.keySalt);
    await expect(unlockIdentity(NEW, after)).resolves.toBeDefined();
    await expect(unlockIdentity(OLD, after)).rejects.toThrow();
  });

  it('19. cofre desatualizado (outro aparelho trocou antes): 409 VAULT_CHANGED e nada muda', async () => {
    const { headers, vault } = await setupUser();
    const first = await changePassphrase({ current: OLD, next: NEW, vault });
    const stale = await changePassphrase({
      current: OLD,
      next: 'outra-frase-bem-diferente',
      vault,
    });
    expect((await put(headers, first)).statusCode).toBe(204);

    const res = await put(headers, stale);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'VAULT_CHANGED' } });
    expect((await me(headers)).encryptedPrivateKey).toBe(first.encryptedPrivateKey);
  });

  it('20. sem cofre ainda: 409 KEYS_NOT_SET', async () => {
    const { headers, vault } = await setupUser(false);
    const next = await changePassphrase({ current: OLD, next: NEW, vault });

    const res = await put(headers, next);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'KEYS_NOT_SET' } });
  });

  describe('21. cofre novo que viola o protocolo: 400 INVALID_KEYS', () => {
    it.each([
      ['custo do KDF abaixo de 600.000', { keyParams: 'pbkdf2-sha256$310000' }],
      ['salt curto', { keySalt: 'AAAA' }],
      ['cofre de tamanho implausível', { encryptedPrivateKey: 'AAAA' }],
    ])('%s', async (_name, override) => {
      const { headers, vault } = await setupUser();
      const next = await changePassphrase({ current: OLD, next: NEW, vault });

      const res = await put(headers, { ...next, ...override });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: { code: 'INVALID_KEYS' } });
      expect((await me(headers)).encryptedPrivateKey).toBe(vault.encryptedPrivateKey);
    });
  });

  it('22. campo a mais (publicKey ou qualquer outro): 400 VALIDATION_ERROR e a identidade não muda', async () => {
    const { headers, vault } = await setupUser();
    const other = await createIdentityBundle(OLD);
    const next = await changePassphrase({ current: OLD, next: NEW, vault });

    for (const extra of [{ publicKey: other.upload.publicKey }, { qualquer: 'coisa' }]) {
      const res = await put(headers, { ...next, ...extra });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    }
    expect((await me(headers)).publicKey).toBe(vault.publicKey);
  });

  it('22b. corpo vazio ou campo faltando: 400 VALIDATION_ERROR', async () => {
    const { headers } = await setupUser();

    expect((await put(headers, {})).statusCode).toBe(400);
  });

  it('23. sem sessão: 401; banido: 403', async () => {
    const { user, vault } = await setupUser();
    const next = await changePassphrase({ current: OLD, next: NEW, vault });

    expect(
      (await t.app.inject({ method: 'PUT', url: '/api/users/me/vault', payload: next })).statusCode,
    ).toBe(401);
    expect((await put(t.as({ ...user, banned: true }), next)).statusCode).toBe(403);
  });

  it('24. no máximo 5 tentativas por minuto; a 6ª responde 429', async () => {
    const { headers, vault } = await setupUser();
    const next = await changePassphrase({ current: OLD, next: NEW, vault });
    const unrelated = (await createIdentityBundle(OLD)).upload.encryptedPrivateKey;
    const stale = { ...next, currentEncryptedPrivateKey: unrelated };

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await put(headers, stale)).statusCode);
    }

    expect(statuses).toEqual([409, 409, 409, 409, 409, 429]);
  });
});

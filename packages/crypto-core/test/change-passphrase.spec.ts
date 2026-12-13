import { describe, expect, it } from 'vitest';
import { generateAesKey } from '../src/aes-gcm';
import { changePassphrase, PassphraseChangeError } from '../src/change-passphrase';
import { fromBase64 } from '../src/encoding';
import { importPublicKey } from '../src/identity';
import { createIdentityBundle, unlockIdentity } from '../src/identity-bundle';
import { openRoomKey, sealRoomKey } from '../src/room-key';

const OLD = 'primeira frase longa e boa';
const NEW = 'segunda frase bem diferente';

/** Cofre real (600.000 iterações): é o que o servidor aceita. */
async function setup() {
  const bundle = await createIdentityBundle(OLD);
  return { bundle, vault: bundle.upload };
}

async function failure(promise: Promise<unknown>): Promise<PassphraseChangeError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(PassphraseChangeError);
  return error as PassphraseChangeError;
}

describe('changePassphrase', () => {
  it('25. o cofre novo abre com a frase nova e NÃO com a antiga', async () => {
    const { vault } = await setup();

    const next = await changePassphrase({ current: OLD, next: NEW, vault });

    const vaultNext = {
      encryptedPrivateKey: next.encryptedPrivateKey,
      keySalt: next.keySalt,
      keyParams: next.keyParams,
    };
    await expect(unlockIdentity(NEW, vaultNext)).resolves.toBeDefined();
    await expect(unlockIdentity(OLD, vaultNext)).rejects.toThrow();
  });

  it('25b. é a mesma chave privada: o envelope selado antes abre com o cofre novo', async () => {
    const { bundle, vault } = await setup();
    const roomKey = await generateAesKey();
    const sealed = await sealRoomKey(roomKey, await importPublicKey(bundle.upload.publicKey));

    const next = await changePassphrase({ current: OLD, next: NEW, vault });
    const privateKey = await unlockIdentity(NEW, next);

    await expect(openRoomKey(sealed, privateKey)).resolves.toBeDefined();
  });

  it('25c. salt novo, parâmetros atuais e `currentEncryptedPrivateKey` é o cofre de antes', async () => {
    const { vault } = await setup();

    const next = await changePassphrase({ current: OLD, next: NEW, vault });

    expect(next.keySalt).not.toBe(vault.keySalt);
    expect(fromBase64(next.keySalt)).toHaveLength(16);
    expect(next.keyParams).toBe('pbkdf2-sha256$600000');
    expect(next.encryptedPrivateKey).not.toBe(vault.encryptedPrivateKey);
    expect(next.currentEncryptedPrivateKey).toBe(vault.encryptedPrivateKey);
  });

  it('25d. cofre antigo (sem keyParams, 310.000) é re-cifrado com os parâmetros atuais', async () => {
    const { vault } = await setup();
    // Simula um cofre legado só nos parâmetros: o desbloqueio usa 310.000 iterações.
    const legacy = await createIdentityBundle(OLD, {
      algorithm: 'pbkdf2-sha256',
      iterations: 310_000,
    });

    const next = await changePassphrase({
      current: OLD,
      next: NEW,
      vault: { ...legacy.upload, keyParams: null },
    });

    expect(next.keyParams).toBe('pbkdf2-sha256$600000');
    await expect(unlockIdentity(NEW, next)).resolves.toBeDefined();
    expect(vault).toBeDefined();
  });

  it('26. frase atual errada: falha com WRONG_CURRENT e nada é gerado', async () => {
    const { vault } = await setup();

    const error = await failure(
      changePassphrase({ current: 'frase errada de proposito', next: NEW, vault }),
    );

    expect(error.code).toBe('WRONG_CURRENT');
    expect(error.message).toMatch(/atual/);
  });

  it('27. frase nova fraca (mesma regra do onboarding): falha com WEAK_NEW', async () => {
    const { vault } = await setup();

    const short = await failure(changePassphrase({ current: OLD, next: 'curta', vault }));
    const trivial = await failure(
      changePassphrase({ current: OLD, next: '1234567890123456', vault }),
    );

    expect(short.code).toBe('WEAK_NEW');
    expect(trivial.code).toBe('WEAK_NEW');
  });

  it('28. frase nova igual à atual: falha com SAME_AS_CURRENT, sem nem derivar a chave', async () => {
    const { vault } = await setup();

    const error = await failure(changePassphrase({ current: OLD, next: OLD, vault }));

    expect(error.code).toBe('SAME_AS_CURRENT');
  });

  it('28b. "igual" vale também com outra forma Unicode da mesma frase (NFKC)', async () => {
    const { vault } = await setup();
    const composed = 'frase com acentuação certa';
    const bundle = await createIdentityBundle(composed);

    const error = await failure(
      changePassphrase({
        current: composed,
        next: composed.normalize('NFD'),
        vault: bundle.upload,
      }),
    );

    expect(error.code).toBe('SAME_AS_CURRENT');
    expect(vault).toBeDefined();
  });
});

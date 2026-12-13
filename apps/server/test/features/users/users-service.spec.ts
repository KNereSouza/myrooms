import { createIdentityBundle } from '@myrooms/crypto-core';
import type { UploadKeysInput } from '@myrooms/shared-types';
import { describe, expect, it } from 'vitest';
import { createUsersService } from '../../../src/features/users/users-service';
import type { MeRecord, UsersStore } from '../../../src/features/users/users-store';
import { HttpError } from '../../../src/shared/http/index';

// Cofre real (600.000 iterações): o servidor recusa custo menor, então não há atalho de teste.
const { upload: keys } = await createIdentityBundle('cadeira-nuvem-tropa-ferro');

const profile: MeRecord = {
  id: 'u1',
  name: 'Ana',
  email: 'ana@example.com',
  image: null,
  role: 'user',
  publicKey: null,
  encryptedPrivateKey: null,
  keySalt: null,
  keyParams: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
};

function memoryStore(): UsersStore & { saved: Map<string, UploadKeysInput> } {
  const saved = new Map<string, UploadKeysInput>();
  return {
    saved,
    findMe: (userId) =>
      Promise.resolve(userId === profile.id ? { ...profile, ...saved.get(userId) } : null),
    setKeysIfEmpty: (userId, value) => {
      if (saved.has(userId)) {
        return Promise.resolve(false);
      }
      saved.set(userId, value);
      return Promise.resolve(true);
    },
    replaceVault: (userId, expected, next) => {
      const current = saved.get(userId);
      if (!current || current.encryptedPrivateKey !== expected) {
        return Promise.resolve(false);
      }
      saved.set(userId, { ...current, ...next });
      return Promise.resolve(true);
    },
  };
}

describe('users-service.uploadKeys', () => {
  it('grava o cofre no primeiro envio', async () => {
    const store = memoryStore();
    await createUsersService({ users: store }).uploadKeys('u1', keys);
    expect(store.saved.get('u1')).toEqual(keys);
  });

  it('recusa sobrescrever chaves existentes (409)', async () => {
    const service = createUsersService({ users: memoryStore() });
    await service.uploadKeys('u1', keys);
    await expect(service.uploadKeys('u1', keys)).rejects.toMatchObject({
      status: 409,
      code: 'KEYS_ALREADY_SET',
    });
  });

  it('valida o formato com Zod (400) e não aceita texto que não é Base64', async () => {
    const service = createUsersService({ users: memoryStore() });
    const error = await service
      .uploadKeys('u1', { ...keys, publicKey: 'não é base64!' })
      .catch((e) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('aplica as regras do protocolo no servidor (400 INVALID_KEYS)', async () => {
    const service = createUsersService({ users: memoryStore() });
    for (const bad of [
      { keyParams: 'pbkdf2-sha256$310000' },
      { keySalt: 'c2FsdA==' },
      { publicKey: 'cHVi' },
      { encryptedPrivateKey: 'cHJpdg==' },
    ]) {
      await expect(service.uploadKeys('u1', { ...keys, ...bad })).rejects.toMatchObject({
        status: 400,
        code: 'INVALID_KEYS',
      });
    }
  });
});

describe('users-service.getMe', () => {
  it('devolve perfil + cofre com data ISO', async () => {
    const service = createUsersService({ users: memoryStore() });
    await service.uploadKeys('u1', keys);
    const me = await service.getMe('u1');
    expect(me).toMatchObject({ id: 'u1', role: 'user', keyParams: keys.keyParams });
    expect(me.encryptedPrivateKey).toBe(keys.encryptedPrivateKey);
    expect(me.createdAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('cofre ainda não criado vem como null', async () => {
    const me = await createUsersService({ users: memoryStore() }).getMe('u1');
    expect(me.publicKey).toBeNull();
    expect(me.keyParams).toBeNull();
  });

  it('usuário inexistente (404)', async () => {
    await expect(createUsersService({ users: memoryStore() }).getMe('x')).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('users-service.changeVault', () => {
  it('usuário inexistente: 404', async () => {
    const service = createUsersService({ users: memoryStore() });

    const body = {
      currentEncryptedPrivateKey: keys.encryptedPrivateKey,
      encryptedPrivateKey: keys.encryptedPrivateKey,
      keySalt: keys.keySalt,
      keyParams: keys.keyParams,
    };

    await expect(service.changeVault('ninguem', body)).rejects.toMatchObject({ status: 404 });
  });

  it('troca o cofre e mantém a chave pública', async () => {
    const store = memoryStore();
    const service = createUsersService({ users: store });
    await service.uploadKeys('u1', keys);
    const next = await createIdentityBundle('outra-frase-senha-boa');

    await service.changeVault('u1', {
      currentEncryptedPrivateKey: keys.encryptedPrivateKey,
      encryptedPrivateKey: next.upload.encryptedPrivateKey,
      keySalt: next.upload.keySalt,
      keyParams: next.upload.keyParams,
    });

    expect(store.saved.get('u1')).toMatchObject({
      publicKey: keys.publicKey,
      encryptedPrivateKey: next.upload.encryptedPrivateKey,
    });
  });

  it('cofre atual diferente do informado: VAULT_CHANGED (409)', async () => {
    const service = createUsersService({ users: memoryStore() });
    await service.uploadKeys('u1', keys);
    const next = await createIdentityBundle('outra-frase-senha-boa');

    const attempt = service.changeVault('u1', {
      currentEncryptedPrivateKey: next.upload.encryptedPrivateKey,
      encryptedPrivateKey: next.upload.encryptedPrivateKey,
      keySalt: next.upload.keySalt,
      keyParams: next.upload.keyParams,
    });

    await expect(attempt).rejects.toBeInstanceOf(HttpError);
    await expect(attempt).rejects.toMatchObject({ status: 409, code: 'VAULT_CHANGED' });
  });
});

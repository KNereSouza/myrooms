import { describe, expect, it } from 'vitest';
import { HttpError } from '../../shared/http/index';
import type { KeysStore } from './keys-store';
import { createUsersService } from './users-service';

const keys = { publicKey: 'cHVi', encryptedPrivateKey: 'cHJpdg==', keySalt: 'c2FsdA==' };

function memoryStore(): KeysStore & { saved: Map<string, unknown> } {
  const saved = new Map<string, unknown>();
  return {
    saved,
    setIfEmpty: (userId, value) => {
      if (saved.has(userId)) {
        return Promise.resolve(false);
      }
      saved.set(userId, value);
      return Promise.resolve(true);
    },
  };
}

describe('users-service.uploadKeys', () => {
  it('grava as chaves no primeiro envio', async () => {
    const store = memoryStore();
    await createUsersService({ keys: store }).uploadKeys('u1', keys);
    expect(store.saved.get('u1')).toEqual(keys);
  });

  it('recusa sobrescrever chaves existentes (409)', async () => {
    const service = createUsersService({ keys: memoryStore() });
    await service.uploadKeys('u1', keys);
    await expect(service.uploadKeys('u1', keys)).rejects.toMatchObject({
      status: 409,
      code: 'KEYS_ALREADY_SET',
    });
  });

  it('valida a entrada com Zod (400) e não aceita texto que não é Base64', async () => {
    const service = createUsersService({ keys: memoryStore() });
    const error = await service
      .uploadKeys('u1', { ...keys, publicKey: 'não é base64!' })
      .catch((e) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});

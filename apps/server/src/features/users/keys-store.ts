import type { UploadKeysInput } from '@myrooms/shared-types';
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

/** Persistência do material E2EE do usuário (só público ou cifrado — ver security-e2ee.md). */
export interface KeysStore {
  /** Grava as chaves só se o usuário ainda não tiver nenhuma. Retorna `false` se já tinha. */
  setIfEmpty(userId: string, keys: UploadKeysInput): Promise<boolean>;
}

/**
 * `KeysStore` no Postgres: o `UPDATE ... WHERE public_key IS NULL` garante gravação única e
 * atômica.
 */
export function drizzleKeysStore(db: Db): KeysStore {
  return {
    async setIfEmpty(userId, keys) {
      const updated = await db
        .update(schema.users)
        .set({
          publicKey: keys.publicKey,
          encryptedPrivateKey: keys.encryptedPrivateKey,
          keySalt: keys.keySalt,
        })
        .where(and(eq(schema.users.id, userId), isNull(schema.users.publicKey)))
        .returning({ id: schema.users.id });
      return updated.length > 0;
    },
  };
}

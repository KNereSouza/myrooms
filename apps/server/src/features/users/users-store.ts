import type { Me, UploadKeysInput } from '@myrooms/shared-types';
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

/** Linha do usuário como o serviço precisa (datas ainda como `Date`). */
export type MeRecord = Omit<Me, 'createdAt' | 'role'> & { role: string; createdAt: Date };

/** Persistência do usuário e do material E2EE (só público ou cifrado — ver security-e2ee.md). */
export interface UsersStore {
  findMe(userId: string): Promise<MeRecord | null>;
  /** Grava as chaves só se o usuário ainda não tiver nenhuma. Retorna `false` se já tinha. */
  setKeysIfEmpty(userId: string, keys: UploadKeysInput): Promise<boolean>;
  /**
   * Troca o cofre (frase-senha nova) só se o cofre atual ainda for `expected`. Retorna `false` se
   * mudou no meio (outro aparelho trocou antes). A chave pública nunca é tocada.
   */
  replaceVault(userId: string, expected: string, next: Vault): Promise<boolean>;
}

export interface Vault {
  encryptedPrivateKey: string;
  keySalt: string;
  keyParams: string;
}

/**
 * `UsersStore` no Postgres: o `UPDATE ... WHERE public_key IS NULL` garante gravação única e
 * atômica do cofre.
 */
export function drizzleUsersStore(db: Db): UsersStore {
  const u = schema.users;
  return {
    async findMe(userId) {
      const [row] = await db
        .select({
          id: u.id,
          name: u.name,
          email: u.email,
          image: u.image,
          role: u.role,
          publicKey: u.publicKey,
          encryptedPrivateKey: u.encryptedPrivateKey,
          keySalt: u.keySalt,
          keyParams: u.keyParams,
          createdAt: u.createdAt,
        })
        .from(u)
        .where(eq(u.id, userId))
        .limit(1);
      return row ?? null;
    },
    async setKeysIfEmpty(userId, keys) {
      const updated = await db
        .update(u)
        .set({
          publicKey: keys.publicKey,
          encryptedPrivateKey: keys.encryptedPrivateKey,
          keySalt: keys.keySalt,
          keyParams: keys.keyParams,
        })
        .where(and(eq(u.id, userId), isNull(u.publicKey)))
        .returning({ id: u.id });
      return updated.length > 0;
    },
    async replaceVault(userId, expected, next) {
      const updated = await db
        .update(u)
        .set({
          encryptedPrivateKey: next.encryptedPrivateKey,
          keySalt: next.keySalt,
          keyParams: next.keyParams,
        })
        .where(and(eq(u.id, userId), eq(u.encryptedPrivateKey, expected)))
        .returning({ id: u.id });
      return updated.length > 0;
    },
  };
}

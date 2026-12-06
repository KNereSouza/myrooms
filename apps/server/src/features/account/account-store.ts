import { and, desc, eq, gt, ne } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

export interface SessionRecord {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  /** Último uso (`updated_at`, atualizado pelo Better Auth a cada `updateAge`). */
  lastSeenAt: Date;
  expiresAt: Date;
}

/** Persistência das sessões do usuário (tabela `sessions`). Nunca lê nem devolve o token. */
export interface AccountStore {
  /** Sessões não expiradas do usuário. */
  listActive(userId: string, now: Date): Promise<SessionRecord[]>;
  /** A sessão, só se for deste usuário. */
  findOwned(userId: string, id: string): Promise<SessionRecord | null>;
  remove(id: string): Promise<void>;
  /** Apaga todas as do usuário exceto `keepId`; devolve os ids apagados. */
  removeOthers(userId: string, keepId: string): Promise<string[]>;
}

const columns = {
  id: schema.sessions.id,
  ipAddress: schema.sessions.ipAddress,
  userAgent: schema.sessions.userAgent,
  createdAt: schema.sessions.createdAt,
  lastSeenAt: schema.sessions.updatedAt,
  expiresAt: schema.sessions.expiresAt,
};

export function drizzleAccountStore(db: Db): AccountStore {
  const s = schema.sessions;
  return {
    listActive: (userId, now) =>
      db
        .select(columns)
        .from(s)
        .where(and(eq(s.userId, userId), gt(s.expiresAt, now)))
        .orderBy(desc(s.updatedAt)),
    async findOwned(userId, id) {
      const [row] = await db
        .select(columns)
        .from(s)
        .where(and(eq(s.id, id), eq(s.userId, userId)))
        .limit(1);
      return row ?? null;
    },
    async remove(id) {
      await db.delete(s).where(eq(s.id, id));
    },
    async removeOthers(userId, keepId) {
      const rows = await db
        .delete(s)
        .where(and(eq(s.userId, userId), ne(s.id, keepId)))
        .returning({ id: s.id });
      return rows.map((r) => r.id);
    },
  };
}

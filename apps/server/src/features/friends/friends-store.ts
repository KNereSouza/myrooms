import type { Friendship } from '@myrooms/shared-types';
import { and, eq, or, sql } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

/** Quem pode ser achado por e-mail: só o que a lista de amigos mostra, nunca cofre. */
export interface FriendCandidate {
  id: string;
}

/** Persistência de `friendships`. A unicidade do par (sem direção) vem do índice do banco. */
export interface FriendsStore {
  findUserByEmail(email: string): Promise<FriendCandidate | null>;
  findPair(a: string, b: string): Promise<Friendship | null>;
  /** Insere o pedido; `null` se o par já tem linha (corrida com outro pedido). */
  insertPending(requesterId: string, addresseeId: string): Promise<Friendship | null>;
  /** Marca como aceita só se ainda estiver pendente. `null` se mudou no meio. */
  accept(id: string): Promise<Friendship | null>;
}

type Row = typeof schema.friendships.$inferSelect;

export function toFriendship(row: Row): Friendship {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export function drizzleFriendsStore(db: Db): FriendsStore {
  const f = schema.friendships;
  const u = schema.users;
  return {
    async findUserByEmail(email) {
      const [row] = await db
        .select({ id: u.id })
        .from(u)
        .where(sql`lower(${u.email}) = ${email}`)
        .limit(1);
      return row ?? null;
    },
    async findPair(a, b) {
      const [row] = await db
        .select()
        .from(f)
        .where(
          or(
            and(eq(f.requesterId, a), eq(f.addresseeId, b)),
            and(eq(f.requesterId, b), eq(f.addresseeId, a)),
          ),
        )
        .limit(1);
      return row ? toFriendship(row) : null;
    },
    async insertPending(requesterId, addresseeId) {
      const [row] = await db
        .insert(f)
        .values({ requesterId, addresseeId })
        .onConflictDoNothing()
        .returning();
      return row ? toFriendship(row) : null;
    },
    async accept(id) {
      const [row] = await db
        .update(f)
        .set({ status: 'accepted' })
        .where(and(eq(f.id, id), eq(f.status, 'pending')))
        .returning();
      return row ? toFriendship(row) : null;
    },
  };
}

import type { Friendship, PublicUser } from '@myrooms/shared-types';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

/** Quem pode ser achado por e-mail: só o que a lista de amigos mostra, nunca cofre. */
export interface FriendCandidate {
  id: string;
}

/** Uma amizade do ponto de vista de quem lista: a linha e o outro usuário (só dados públicos). */
export interface FriendshipEntry {
  friendship: Friendship;
  other: PublicUser;
}

/** Persistência de `friendships`. A unicidade do par (sem direção) vem do índice do banco. */
export interface FriendsStore {
  findUserByEmail(email: string): Promise<FriendCandidate | null>;
  findPair(a: string, b: string): Promise<Friendship | null>;
  /** Insere o pedido; `null` se o par já tem linha (corrida com outro pedido). */
  insertPending(requesterId: string, addresseeId: string): Promise<Friendship | null>;
  /** Marca como aceita só se ainda estiver pendente. `null` se mudou no meio. */
  accept(id: string): Promise<Friendship | null>;
  findById(id: string): Promise<Friendship | null>;
  /** Ids dos amigos aceitos do usuário (quem recebe a presença dele). */
  acceptedFriendIds(userId: string): Promise<string[]>;
  /** Todas as linhas em que o usuário é parte, das mais novas para as mais antigas. */
  listFor(userId: string): Promise<FriendshipEntry[]>;
  /** Apaga a linha só se ainda estiver pendente (recusa). `false` se mudou no meio. */
  removePending(id: string): Promise<boolean>;
  /** Apaga a linha em qualquer status (desfazer, cancelar, desbloquear). */
  remove(id: string): Promise<void>;
  /** Vira `blocked` com o bloqueador em `requesterId` (reescreve a direção se preciso). */
  block(id: string, blockerId: string, blockedId: string): Promise<Friendship | null>;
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
    async listFor(userId) {
      const other = sql`case when ${f.requesterId} = ${userId} then ${f.addresseeId} else ${f.requesterId} end`;
      const rows = await db
        .select({
          friendship: f,
          other: { id: u.id, name: u.name, image: u.image, publicKey: u.publicKey },
        })
        .from(f)
        .innerJoin(u, sql`${u.id} = ${other}`)
        .where(or(eq(f.requesterId, userId), eq(f.addresseeId, userId)))
        .orderBy(desc(f.createdAt));
      return rows.map((r) => ({ friendship: toFriendship(r.friendship), other: r.other }));
    },
    async acceptedFriendIds(userId) {
      const rows = await db
        .select({ requesterId: f.requesterId, addresseeId: f.addresseeId })
        .from(f)
        .where(
          and(eq(f.status, 'accepted'), or(eq(f.requesterId, userId), eq(f.addresseeId, userId))),
        );
      return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
    },
    async findById(id) {
      const [row] = await db.select().from(f).where(eq(f.id, id)).limit(1);
      return row ? toFriendship(row) : null;
    },
    async removePending(id) {
      const rows = await db
        .delete(f)
        .where(and(eq(f.id, id), eq(f.status, 'pending')))
        .returning({ id: f.id });
      return rows.length > 0;
    },
    async remove(id) {
      await db.delete(f).where(eq(f.id, id));
    },
    async block(id, blockerId, blockedId) {
      const [row] = await db
        .update(f)
        .set({ status: 'blocked', requesterId: blockerId, addresseeId: blockedId })
        .where(eq(f.id, id))
        .returning();
      return row ? toFriendship(row) : null;
    },
  };
}

import type {
  MemberKeyEnvelope,
  PublicUser,
  Room,
  RoomDetail,
  RoomSummary,
  RoomType,
} from '@myrooms/shared-types';
import { and, asc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

export interface NewRoom {
  type: RoomType;
  name: string | null;
  ownerId: string;
  /** Só nas DMs: `menor:maior` dos ids. */
  dmPairKey: string | null;
  /** Envelopes da versão 1, um por membro (inclui quem cria). */
  members: MemberKeyEnvelope[];
}

/** Persistência de salas, membros e envelopes. Nenhum método vê ou devolve RoomKey em claro. */
export interface RoomsStore {
  findUsers(ids: string[]): Promise<PublicUser[]>;
  findDm(dmPairKey: string): Promise<Room | null>;
  /** Cria sala, membros e envelopes v1 de uma vez; `null` se a DM do par já existe (corrida). */
  createRoom(input: NewRoom): Promise<Room | null>;
  /** Sala vista por um membro; `null` se não é membro (ou a sala não existe). */
  detailFor(roomId: string, userId: string): Promise<RoomDetail | null>;
  listFor(userId: string): Promise<RoomSummary[]>;
  /** Marca a sala como lida agora para o membro; `false` se não é membro. */
  markRead(roomId: string, userId: string): Promise<boolean>;
  /** Ids dos membros da sala; vazio se a sala não existe. Uso interno do servidor (sem checar quem pede). */
  memberIds(roomId: string): Promise<string[]>;
  /** A sala e os ids dos membros, vistos por um membro; `null` se não é membro. */
  roomFor(roomId: string, userId: string): Promise<{ room: Room; memberIds: string[] } | null>;
  /**
   * Rotação: só se a sala ainda está na versão `expected`, troca os membros pela lista completa e
   * grava os envelopes da versão `expected + 1`. Quem saiu perde todos os envelopes. `false` se a
   * versão mudou no meio (outra troca ganhou).
   */
  changeMembers(roomId: string, expected: number, members: MemberKeyEnvelope[]): Promise<boolean>;
  /** Apaga a sala; membros, envelopes e mensagens saem por cascata no banco. */
  deleteRoom(roomId: string): Promise<void>;
}

type RoomRow = typeof schema.rooms.$inferSelect;

export function toRoom(row: RoomRow): Room {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    ownerId: row.ownerId,
    keyVersion: row.keyVersion,
    createdAt: row.createdAt.toISOString(),
  };
}

interface Stats extends Record<string, unknown> {
  roomId: string;
  lastAt: Date | string | null;
  unread: string | number;
}

export function drizzleRoomsStore(db: Db): RoomsStore {
  const { rooms, roomMembers, roomKeyEnvelopes, users } = schema;

  return {
    findUsers(ids) {
      if (ids.length === 0) {
        return Promise.resolve([]);
      }
      return db
        .select({ id: users.id, name: users.name, image: users.image, publicKey: users.publicKey })
        .from(users)
        .where(inArray(users.id, ids));
    },

    async findDm(dmPairKey) {
      const [row] = await db.select().from(rooms).where(eq(rooms.dmPairKey, dmPairKey)).limit(1);
      return row ? toRoom(row) : null;
    },

    createRoom(input) {
      return db.transaction(async (tx) => {
        const [room] = await tx
          .insert(rooms)
          .values({
            type: input.type,
            name: input.name,
            ownerId: input.ownerId,
            dmPairKey: input.dmPairKey,
          })
          .onConflictDoNothing({ target: rooms.dmPairKey })
          .returning();
        if (!room) {
          return null;
        }
        await tx
          .insert(roomMembers)
          .values(input.members.map((m) => ({ roomId: room.id, userId: m.userId })));
        await tx.insert(roomKeyEnvelopes).values(
          input.members.map((m) => ({
            roomId: room.id,
            userId: m.userId,
            keyVersion: room.keyVersion,
            encryptedRoomKey: m.encryptedRoomKey,
          })),
        );
        return toRoom(room);
      });
    },

    async detailFor(roomId, userId) {
      const [mine] = await db
        .select({ room: rooms })
        .from(roomMembers)
        .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .limit(1);
      if (!mine) {
        return null;
      }
      const [members, keys] = await Promise.all([
        db
          .select({
            id: users.id,
            name: users.name,
            image: users.image,
            publicKey: users.publicKey,
          })
          .from(roomMembers)
          .innerJoin(users, eq(users.id, roomMembers.userId))
          .where(eq(roomMembers.roomId, roomId))
          .orderBy(asc(roomMembers.joinedAt), asc(users.id)),
        db
          .select({
            keyVersion: roomKeyEnvelopes.keyVersion,
            encryptedRoomKey: roomKeyEnvelopes.encryptedRoomKey,
          })
          .from(roomKeyEnvelopes)
          .where(and(eq(roomKeyEnvelopes.roomId, roomId), eq(roomKeyEnvelopes.userId, userId)))
          .orderBy(asc(roomKeyEnvelopes.keyVersion)),
      ]);
      return { ...toRoom(mine.room), members, keys };
    },

    async markRead(roomId, userId) {
      const [row] = await db
        .update(roomMembers)
        .set({ lastReadAt: sql`now()` })
        .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
        .returning({ userId: roomMembers.userId });
      return row !== undefined;
    },

    async memberIds(roomId) {
      const rows = await db
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, roomId));
      return rows.map((r) => r.userId);
    },

    async roomFor(roomId, userId) {
      const members = await db
        .select({ userId: roomMembers.userId })
        .from(roomMembers)
        .where(eq(roomMembers.roomId, roomId));
      if (!members.some((m) => m.userId === userId)) {
        return null;
      }
      const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
      return room ? { room: toRoom(room), memberIds: members.map((m) => m.userId) } : null;
    },

    async deleteRoom(roomId) {
      await db.delete(rooms).where(eq(rooms.id, roomId));
    },

    changeMembers(roomId, expected, members) {
      return db.transaction(async (tx) => {
        const next = expected + 1;
        const [bumped] = await tx
          .update(rooms)
          .set({ keyVersion: next })
          .where(and(eq(rooms.id, roomId), eq(rooms.keyVersion, expected)))
          .returning({ id: rooms.id });
        if (!bumped) {
          return false;
        }
        const keep = members.map((m) => m.userId);
        await tx
          .delete(roomMembers)
          .where(and(eq(roomMembers.roomId, roomId), notInArray(roomMembers.userId, keep)));
        await tx
          .delete(roomKeyEnvelopes)
          .where(
            and(eq(roomKeyEnvelopes.roomId, roomId), notInArray(roomKeyEnvelopes.userId, keep)),
          );
        await tx
          .insert(roomMembers)
          .values(keep.map((userId) => ({ roomId, userId })))
          .onConflictDoNothing();
        await tx.insert(roomKeyEnvelopes).values(
          members.map((m) => ({
            roomId,
            userId: m.userId,
            keyVersion: next,
            encryptedRoomKey: m.encryptedRoomKey,
          })),
        );
        return true;
      });
    },

    async listFor(userId) {
      const mine = await db
        .select({ room: rooms })
        .from(roomMembers)
        .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
        .where(eq(roomMembers.userId, userId));
      if (mine.length === 0) {
        return [];
      }
      const ids = mine.map((m) => m.room.id);
      const [members, stats] = await Promise.all([
        db
          .select({
            roomId: roomMembers.roomId,
            id: users.id,
            name: users.name,
            image: users.image,
          })
          .from(roomMembers)
          .innerJoin(users, eq(users.id, roomMembers.userId))
          .where(inArray(roomMembers.roomId, ids))
          .orderBy(asc(roomMembers.joinedAt), asc(users.id)),
        // Só conta o que a pessoa pode abrir: mensagens da versão em que entrou em diante.
        db.execute<Stats>(sql`
          select m.room_id as "roomId", max(m.created_at) as "lastAt",
            count(*) filter (where m.sender_id <> ${userId} and m.created_at > rm.last_read_at) as unread
          from messages m
          join room_members rm on rm.room_id = m.room_id and rm.user_id = ${userId}
          where m.room_id in (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`, `,
          )})
            and m.key_version >= coalesce((
              select min(e.key_version) from room_key_envelopes e
              where e.room_id = m.room_id and e.user_id = ${userId}), 1)
          group by m.room_id`),
      ]);
      const statsByRoom = new Map(stats.rows.map((s) => [s.roomId, s]));
      const summaries = mine.map(({ room }): RoomSummary & { sortAt: number } => {
        const s = statsByRoom.get(room.id);
        const last = s?.lastAt ? new Date(s.lastAt) : null;
        return {
          ...toRoom(room),
          members: members
            .filter((m) => m.roomId === room.id)
            .map(({ id, name, image }) => ({ id, name, image })),
          unreadCount: Math.min(99, Number(s?.unread ?? 0)),
          lastMessageAt: last ? last.toISOString() : null,
          sortAt: (last ?? room.createdAt).getTime(),
        };
      });
      return summaries
        .sort((a, b) => b.sortAt - a.sortAt)
        .map(({ sortAt: _sortAt, ...summary }) => summary);
    },
  };
}

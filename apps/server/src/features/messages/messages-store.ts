import type { EncryptedMessage, SendMessageInput } from '@myrooms/shared-types';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

/** Persistência de `messages`. Só blobs cifrados e metadados de roteamento. */
export interface MessagesStore {
  findById(id: string): Promise<EncryptedMessage | null>;
  /** Grava; `null` se o `id` ou o `attachmentKey` já existem (retentativa ou corrida). */
  insert(senderId: string, input: SendMessageInput): Promise<EncryptedMessage | null>;
  /**
   * Página do histórico, da mais nova para a mais antiga, só de `keyVersion >= minKeyVersion`.
   * `before` é o id da mais antiga que o cliente já tem; devolve `limit + 1` no máximo (o excedente
   * diz se há página anterior). `null` se o cursor não é uma mensagem desta sala.
   */
  page(
    roomId: string,
    minKeyVersion: number,
    before: string | undefined,
    limit: number,
  ): Promise<EncryptedMessage[] | null>;
  /** A menor versão de chave que a pessoa tem na sala (de quando entrou). */
  firstKeyVersion(roomId: string, userId: string): Promise<number>;
  /** Dentre as chaves de anexo dadas, as que alguma mensagem (de qualquer sala) usa. */
  usedAttachmentKeys(keys: string[]): Promise<string[]>;
  /** Versão da chave da mensagem **desta sala** que usa o anexo; `null` se nenhuma usa. */
  attachmentKeyVersion(roomId: string, attachmentKey: string): Promise<number | null>;
}

type Row = typeof schema.messages.$inferSelect;

function toMessage(row: Row): EncryptedMessage {
  return {
    id: row.id,
    roomId: row.roomId,
    senderId: row.senderId,
    keyVersion: row.keyVersion,
    ciphertext: row.ciphertext,
    iv: row.iv,
    attachmentKey: row.attachmentKey,
    attachmentMetaEncrypted: row.attachmentMetaEncrypted,
    createdAt: row.createdAt.toISOString(),
  };
}

export function drizzleMessagesStore(db: Db): MessagesStore {
  const m = schema.messages;
  return {
    async findById(id) {
      const [row] = await db.select().from(m).where(eq(m.id, id)).limit(1);
      return row ? toMessage(row) : null;
    },

    async insert(senderId, input) {
      const [row] = await db
        .insert(m)
        .values({
          id: input.id,
          roomId: input.roomId,
          senderId,
          keyVersion: input.keyVersion,
          ciphertext: input.ciphertext,
          iv: input.iv,
          attachmentKey: input.attachmentKey ?? null,
          attachmentMetaEncrypted: input.attachmentMetaEncrypted ?? null,
        })
        .onConflictDoNothing()
        .returning();
      return row ? toMessage(row) : null;
    },

    async page(roomId, minKeyVersion, before, limit) {
      if (before) {
        const [cursor] = await db
          .select({ id: m.id })
          .from(m)
          .where(and(eq(m.id, before), eq(m.roomId, roomId)))
          .limit(1);
        if (!cursor) {
          return null;
        }
      }
      // Compara no banco (microssegundos): o cursor passado por JS perderia precisão.
      const olderThanCursor = before
        ? sql`(${m.createdAt}, ${m.id}) < (select created_at, id from messages where id = ${before})`
        : undefined;
      const rows = await db
        .select()
        .from(m)
        .where(and(eq(m.roomId, roomId), gte(m.keyVersion, minKeyVersion), olderThanCursor))
        .orderBy(desc(m.createdAt), desc(m.id))
        .limit(limit + 1);
      return rows.map(toMessage);
    },

    async usedAttachmentKeys(keys) {
      if (keys.length === 0) {
        return [];
      }
      const rows = await db
        .select({ key: m.attachmentKey })
        .from(m)
        .where(inArray(m.attachmentKey, keys));
      return rows.flatMap((r) => (r.key === null ? [] : [r.key]));
    },

    async attachmentKeyVersion(roomId, attachmentKey) {
      const [row] = await db
        .select({ keyVersion: m.keyVersion })
        .from(m)
        .where(and(eq(m.roomId, roomId), eq(m.attachmentKey, attachmentKey)))
        .limit(1);
      return row?.keyVersion ?? null;
    },

    async firstKeyVersion(roomId, userId) {
      const e = schema.roomKeyEnvelopes;
      const [row] = await db
        .select({ version: sql<number>`min(${e.keyVersion})` })
        .from(e)
        .where(and(eq(e.roomId, roomId), eq(e.userId, userId)));
      return row?.version ?? 1;
    },
  };
}

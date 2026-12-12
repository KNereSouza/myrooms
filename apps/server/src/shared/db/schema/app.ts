import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const roleEnum = pgEnum('role', ['admin', 'user']);
export const friendshipStatusEnum = pgEnum('friendship_status', ['pending', 'accepted', 'blocked']);
export const roomTypeEnum = pgEnum('room_type', ['dm', 'group']);

export const allowedEmails = pgTable('allowed_emails', {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  role: roleEnum().notNull().default('user'),
  addedBy: text().references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const friendships = pgTable(
  'friendships',
  {
    id: uuid().primaryKey().defaultRandom(),
    requesterId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addresseeId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: friendshipStatusEnum().notNull().default('pending'),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Um par de usuários tem uma linha só, em qualquer direção (pedidos cruzados e simultâneos).
    uniqueIndex('friendships_pair_uq').on(
      sql`least(${t.requesterId}, ${t.addresseeId})`,
      sql`greatest(${t.requesterId}, ${t.addresseeId})`,
    ),
    index('friendships_addressee_idx').on(t.addresseeId),
    check('friendships_not_self', sql`${t.requesterId} <> ${t.addresseeId}`),
  ],
);

export const rooms = pgTable('rooms', {
  id: uuid().primaryKey().defaultRandom(),
  /** Nulo para DMs. */
  name: text(),
  type: roomTypeEnum().notNull(),
  ownerId: text()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Versão atual da RoomKey. Sobe a cada mudança de membros (adicionar ou remover). */
  keyVersion: integer().notNull().default(1),
  /** Só nas DMs: os dois ids ordenados (`menor:maior`). O índice único garante uma DM por par. */
  dmPairKey: text().unique(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const roomMembers = pgTable(
  'room_members',
  {
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Marcador de leitura: mensagens de outras pessoas depois dele contam como não lidas. */
    lastReadAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index('room_members_user_idx').on(t.userId),
  ],
);

/**
 * RoomKey selada (ECIES) para um membro, **uma por versão**. Quem fica mantém as versões antigas
 * (para ler o histórico); quem entra recebe só a versão em que entrou; quem sai perde todas.
 * NUNCA em texto claro.
 */
export const roomKeyEnvelopes = pgTable(
  'room_key_envelopes',
  {
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    keyVersion: integer().notNull(),
    encryptedRoomKey: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId, t.keyVersion] }),
    index('room_key_envelopes_user_idx').on(t.userId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    senderId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Conteúdo cifrado com a RoomKey (AES-256-GCM, Base64). */
    ciphertext: text().notNull(),
    /** IV de 12 bytes (Base64). */
    iv: text().notNull(),
    /** Versão da RoomKey que cifrou esta mensagem. */
    keyVersion: integer().notNull(),
    /** Chave do objeto no bucket S3 (blob cifrado). */
    attachmentKey: text(),
    /** Metadados do anexo (nome, mime, tamanho, chave do arquivo) cifrados com a RoomKey. */
    attachmentMetaEncrypted: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('messages_room_created_idx').on(t.roomId, t.createdAt, t.id),
    // Cada objeto do bucket pertence a uma mensagem só (spec anexos.md, item 16).
    uniqueIndex('messages_attachment_key_uniq')
      .on(t.attachmentKey)
      .where(sql`${t.attachmentKey} is not null`),
  ],
);

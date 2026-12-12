import {
  type EncryptedMessage,
  type MessagesPage,
  messagesQuerySchema,
  type SendMessageInput,
  type ServerWsEvent,
  uuidSchema,
} from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import type { MessagesStore } from './messages-store';

/** Quem é membro de qual sala (a regra vive em `rooms`; aqui só o que o chat precisa saber). */
export interface RoomAccess {
  roomFor(
    roomId: string,
    userId: string,
  ): Promise<{ room: { type: 'dm' | 'group'; keyVersion: number }; memberIds: string[] } | null>;
}

export interface MessagesServiceDeps {
  store: MessagesStore;
  rooms: RoomAccess;
  kv: Kv;
  /** Ids dos amigos aceitos: uma DM só aceita mensagens enquanto a amizade existir. */
  friendIds: (userId: string) => Promise<string[]>;
  /** Entrega um evento a todos os aparelhos conectados de um usuário. */
  notify: (userId: string, event: ServerWsEvent) => void;
}

/** Envios por pessoa em cada janela. */
const SENDS_PER_WINDOW = 20;
/** O aviso de "digitando" sai no máximo uma vez a cada tantos segundos, por pessoa e sala. */
const TYPING_INTERVAL_SECONDS = 2;
const WINDOW_SECONDS = 10;

const wsError = (code: string, message: string, currentKeyVersion?: number): ServerWsEvent => ({
  type: 'error',
  code,
  message,
  ...(currentKeyVersion === undefined ? {} : { currentKeyVersion }),
});

/** O mesmo `id` só vale como retentativa se for da mesma pessoa e da mesma sala. */
const isRetry = (existing: EncryptedMessage, senderId: string, roomId: string) =>
  existing.senderId === senderId && existing.roomId === roomId;

/** Regras do chat (spec `salas-chat.md`): o servidor só guarda e entrega blobs cifrados. */
export function createMessagesService(deps: MessagesServiceDeps) {
  const { store, rooms, kv, friendIds, notify } = deps;

  const deliver = (message: EncryptedMessage, recipients: string[]) => {
    for (const userId of recipients) {
      notify(userId, { type: 'message.new', message });
    }
  };

  /** DM: o outro membro precisa continuar sendo amigo aceito. */
  const dmStillFriends = async (userId: string, memberIds: string[]) => {
    const other = memberIds.find((id) => id !== userId);
    return other !== undefined && (await friendIds(userId)).includes(other);
  };

  /** A sala está em outra versão de chave, ou a DM perdeu a amizade: o envio é recusado. */
  const roomRefuses = async (
    userId: string,
    keyVersion: number,
    found: { room: { type: 'dm' | 'group'; keyVersion: number }; memberIds: string[] },
  ): Promise<ServerWsEvent | null> => {
    if (keyVersion !== found.room.keyVersion) {
      return wsError('STALE_KEY_VERSION', 'a chave da sala mudou', found.room.keyVersion);
    }
    if (found.room.type === 'dm' && !(await dmStillFriends(userId, found.memberIds))) {
      return wsError('NOT_FRIENDS', 'vocês não são mais amigos');
    }
    return null;
  };

  return {
    async send(userId: string, input: SendMessageInput): Promise<ServerWsEvent | null> {
      if (!(await withinLimit(kv, `msg:${userId}`, SENDS_PER_WINDOW, WINDOW_SECONDS))) {
        return wsError('RATE_LIMITED', 'muitas mensagens; aguarde um instante');
      }
      const found = await rooms.roomFor(input.roomId, userId);
      if (!found) {
        return wsError('NOT_FOUND', 'sala não encontrada');
      }
      const existing = await store.findById(input.id);
      if (existing) {
        if (!isRetry(existing, userId, input.roomId)) {
          return wsError('INVALID_MESSAGE', 'id de mensagem já usado');
        }
        deliver(existing, [userId]);
        return null;
      }
      const blocked = await roomRefuses(userId, input.keyVersion, found);
      if (blocked) {
        return blocked;
      }
      const saved = await store.insert(userId, input);
      if (!saved) {
        // Corrida com outro envio do mesmo id: o vencedor já gravou.
        return wsError('INVALID_MESSAGE', 'id de mensagem já usado');
      }
      deliver(saved, found.memberIds);
      return null;
    },

    async typing(userId: string, roomId: string): Promise<void> {
      const found = await rooms.roomFor(roomId, userId);
      if (!found) {
        return;
      }
      const first = await kv.set(
        `typing:${roomId}:${userId}`,
        1,
        'EX',
        TYPING_INTERVAL_SECONDS,
        'NX',
      );
      if (first !== 'OK') {
        return;
      }
      for (const memberId of found.memberIds.filter((id) => id !== userId)) {
        notify(memberId, { type: 'typing', roomId, userId });
      }
    },

    async history(userId: string, rawRoomId: string, rawQuery: unknown): Promise<MessagesPage> {
      const id = uuidSchema.safeParse(rawRoomId);
      const found = id.success ? await rooms.roomFor(id.data, userId) : null;
      if (!id.success || !found) {
        throw new HttpError(404, 'NOT_FOUND', 'sala não encontrada');
      }
      const query = messagesQuerySchema.safeParse(rawQuery);
      if (!query.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', query.error.issues);
      }
      const { before, limit } = query.data;
      const min = await store.firstKeyVersion(id.data, userId);
      const rows = await store.page(id.data, min, before, limit);
      if (!rows) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'cursor inválido');
      }
      const messages = rows.slice(0, limit);
      const last = messages.at(-1);
      return { messages, nextBefore: rows.length > limit && last ? last.id : null };
    },
  };
}

export type MessagesService = ReturnType<typeof createMessagesService>;

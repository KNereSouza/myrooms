import {
  createRoomInputSchema,
  type RoomDetail,
  type RoomSummary,
  type ServerWsEvent,
  uuidSchema,
} from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { RoomsStore } from './rooms-store';

/** Entrega um evento a todos os aparelhos conectados de um usuário. */
export type Notify = (userId: string, event: ServerWsEvent) => void;

export interface RoomsServiceDeps {
  store: RoomsStore;
  notify: Notify;
  /** Ids dos amigos **aceitos** (sem pendentes nem bloqueados): quem pode entrar em salas. */
  friendIds: (userId: string) => Promise<string[]>;
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'sala não encontrada');
const notFriends = () => new HttpError(403, 'NOT_FRIENDS', 'só amigos entram na mesma sala');

/** Envelope fora do formato tem código próprio; o resto da entrada inválida, `VALIDATION_ERROR`. */
function parseCreate(input: unknown) {
  const parsed = createRoomInputSchema.safeParse(input);
  if (parsed.success) {
    return parsed.data;
  }
  const envelope = parsed.error.issues.some((i) => i.path.includes('encryptedRoomKey'));
  throw new HttpError(
    400,
    envelope ? 'INVALID_ENVELOPE' : 'VALIDATION_ERROR',
    'entrada inválida',
    parsed.error.issues,
  );
}

/** Chave estável do par de uma DM: os dois ids ordenados. */
export const dmPairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

/**
 * Regras de salas (spec `salas-chat.md`). O servidor só confere quem pode estar na sala e o formato
 * dos envelopes; o conteúdo deles é opaco (a RoomKey só existe nos clientes).
 */
export function createRoomsService(deps: RoomsServiceDeps) {
  const { store, notify, friendIds } = deps;

  const detail = async (roomId: string, userId: string): Promise<RoomDetail> => {
    const found = await store.detailFor(roomId, userId);
    if (!found) {
      throw notFound();
    }
    return found;
  };

  /** Todos os outros precisam ser amigos aceitos de quem age. */
  const assertCanInvite = async (actorId: string, others: string[]) => {
    const friends = new Set(await friendIds(actorId));
    if (!others.every((id) => friends.has(id))) {
      throw notFriends();
    }
  };

  /** Todos precisam ter criado o cofre: sem chave pública não há para quem selar a RoomKey. */
  const assertAllHaveKeys = async (ids: string[]) => {
    const people = await store.findUsers(ids);
    if (people.length !== ids.length || people.some((p) => p.publicKey === null)) {
      throw new HttpError(409, 'MEMBER_KEYS_NOT_SET', 'alguém ainda não criou a frase-senha');
    }
  };

  /** Corrida: a outra pessoa criou a mesma DM um instante antes; devolve a que venceu. */
  const existingAfterRace = async (pairKey: string | null, actorId: string) => {
    const winner = pairKey ? await store.findDm(pairKey) : null;
    if (!winner) {
      throw new HttpError(500, 'INTERNAL', 'não foi possível criar a sala');
    }
    return detail(winner.id, actorId);
  };

  /** Valida a entrada, exige quem cria na lista e que os demais sejam seus amigos. */
  const plan = async (actorId: string, input: unknown) => {
    const data = parseCreate(input);
    const ids = data.members.map((m) => m.userId);
    if (!ids.includes(actorId)) {
      throw new HttpError(400, 'INVALID_MEMBERS', 'quem cria precisa estar na lista de membros');
    }
    const others = ids.filter((id) => id !== actorId);
    await assertCanInvite(actorId, others);
    return { data, others };
  };

  return {
    async create(actorId: string, input: unknown): Promise<{ room: RoomDetail; created: boolean }> {
      const { data, others } = await plan(actorId, input);
      const pairKey = data.type === 'dm' ? dmPairKey(actorId, others[0] ?? '') : null;
      const existing = pairKey ? await store.findDm(pairKey) : null;
      if (existing) {
        return { room: await detail(existing.id, actorId), created: false };
      }
      await assertAllHaveKeys([actorId, ...others]);

      const room = await store.createRoom({
        type: data.type,
        name: data.name,
        ownerId: actorId,
        dmPairKey: pairKey,
        members: data.members,
      });
      if (room) {
        for (const userId of others) {
          notify(userId, { type: 'room.created', room });
        }
        return { room: await detail(room.id, actorId), created: true };
      }
      return { room: await existingAfterRace(pairKey, actorId), created: false };
    },

    list: (userId: string): Promise<RoomSummary[]> => store.listFor(userId),

    open(userId: string, rawId: string): Promise<RoomDetail> {
      const id = uuidSchema.safeParse(rawId);
      if (!id.success) {
        throw notFound();
      }
      return detail(id.data, userId);
    },
  };
}

export type RoomsService = ReturnType<typeof createRoomsService>;

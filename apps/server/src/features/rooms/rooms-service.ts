import {
  type CallEndReason,
  changeMembersInputSchema,
  createRoomInputSchema,
  keyVersionSchema,
  type Room,
  type RoomDetail,
  type RoomSummary,
  type ServerWsEvent,
  uuidSchema,
} from '@myrooms/shared-types';
import type { ZodError } from 'zod';
import { HttpError } from '../../shared/http/index';
import type { RoomsStore } from './rooms-store';

/** Entrega um evento a todos os aparelhos conectados de um usuário. */
export type Notify = (userId: string, event: ServerWsEvent) => void;

export interface RoomsServiceDeps {
  store: RoomsStore;
  notify: Notify;
  /** Ids dos amigos **aceitos** (sem pendentes nem bloqueados): quem pode entrar em salas. */
  friendIds: (userId: string) => Promise<string[]>;
  /** Apaga os anexos da sala excluída (nunca lança: o que sobrar a varredura limpa). */
  purgeFiles: (roomId: string) => Promise<void>;
  /** Encerra a chamada da sala, se houver (nunca lança). `memberIds` são todos que devem ser avisados. */
  endCall: (roomId: string, memberIds: string[], reason: CallEndReason) => Promise<void>;
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'sala não encontrada');
const notFriends = () => new HttpError(403, 'NOT_FRIENDS', 'só amigos entram na mesma sala');

/** O contrato exige versão ≥ 2, mas "atual + 1" é conferido contra a sala (409), não aqui. */
const changeSchema = changeMembersInputSchema.extend({ keyVersion: keyVersionSchema });

/** Envelope fora do formato tem código próprio; o resto da entrada inválida, `VALIDATION_ERROR`. */
function parseWith<T>(
  schema: {
    safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: ZodError };
  },
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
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

const conflict = (currentKeyVersion: number) =>
  new HttpError(409, 'KEY_VERSION_CONFLICT', 'a sala mudou; recarregue e tente de novo', {
    currentKeyVersion,
  });

/** Quem gerencia fica na lista e a lista precisa mudar alguma coisa (quem entra ou sai). */
function assertValidChange(ownerId: string, current: string[], next: string[]): void {
  if (!next.includes(ownerId)) {
    throw new HttpError(400, 'INVALID_MEMBERS', 'o admin precisa continuar na sala');
  }
  const same = next.length === current.length && next.every((u) => current.includes(u));
  if (same) {
    throw new HttpError(400, 'INVALID_MEMBERS', 'a lista de membros não mudou');
  }
}

/** Chave estável do par de uma DM: os dois ids ordenados. */
export const dmPairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

/**
 * Regras de salas (spec `salas-chat.md`). O servidor só confere quem pode estar na sala e o formato
 * dos envelopes; o conteúdo deles é opaco (a RoomKey só existe nos clientes).
 */
export function createRoomsService(deps: RoomsServiceDeps) {
  const { store, notify, friendIds, purgeFiles, endCall } = deps;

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

  /** A sala de um grupo que a pessoa admin gerencia: 404 se não é membro, 403/400 nos demais casos. */
  const loadManaged = async (actorId: string, rawId: string) => {
    const id = uuidSchema.safeParse(rawId);
    const found = id.success ? await store.roomFor(id.data, actorId) : null;
    if (!found) {
      throw notFound();
    }
    if (found.room.ownerId !== actorId) {
      throw new HttpError(403, 'NOT_OWNER', 'só o admin da sala pode fazer isso');
    }
    if (found.room.type !== 'group') {
      throw new HttpError(400, 'NOT_A_GROUP', 'só grupos podem ser gerenciados');
    }
    return found;
  };

  /** Quem entrou recebe a sala, quem ficou avisa de nova chave e quem saiu perde a sala. */
  const announce = (actorId: string, room: Room, before: string[], after: string[]) => {
    for (const userId of after.filter((u) => u !== actorId)) {
      notify(
        userId,
        before.includes(userId)
          ? { type: 'room.updated', roomId: room.id }
          : { type: 'room.created', room },
      );
    }
    for (const userId of before.filter((u) => !after.includes(u))) {
      notify(userId, { type: 'room.removed', roomId: room.id });
    }
  };

  /** Versão atual da sala depois de uma troca perdida (ou a que já se conhecia). */
  const currentVersion = async (roomId: string, userId: string, fallback: number) =>
    (await store.roomFor(roomId, userId))?.room.keyVersion ?? fallback;

  /** Valida a entrada, exige quem cria na lista e que os demais sejam seus amigos. */
  const plan = async (actorId: string, input: unknown) => {
    const data = parseWith(createRoomInputSchema, input);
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

    async changeMembers(actorId: string, rawId: string, input: unknown): Promise<void> {
      const { room, memberIds } = await loadManaged(actorId, rawId);
      const data = parseWith(changeSchema, input);
      const next = data.members.map((m) => m.userId);
      assertValidChange(actorId, memberIds, next);
      const added = next.filter((u) => !memberIds.includes(u));
      await assertCanInvite(actorId, added);
      await assertAllHaveKeys(added);
      const advances = data.keyVersion === room.keyVersion + 1;
      if (!advances || !(await store.changeMembers(room.id, room.keyVersion, data.members))) {
        throw conflict(await currentVersion(room.id, actorId, room.keyVersion));
      }
      await endCall(room.id, [...new Set([...memberIds, ...next])], 'key_rotated');
      announce(actorId, { ...room, keyVersion: data.keyVersion }, memberIds, next);
    },

    /** Exclui o grupo (só o admin). Todos os membros, inclusive o admin em outros aparelhos, são avisados. */
    async remove(actorId: string, rawId: string): Promise<void> {
      const { room, memberIds } = await loadManaged(actorId, rawId);
      await store.deleteRoom(room.id);
      await purgeFiles(room.id);
      await endCall(room.id, memberIds, 'room_deleted');
      for (const userId of memberIds) {
        notify(userId, { type: 'room.removed', roomId: room.id });
      }
    },

    async markRead(userId: string, rawId: string): Promise<void> {
      const id = uuidSchema.safeParse(rawId);
      if (!id.success || !(await store.markRead(id.data, userId))) {
        throw notFound();
      }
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

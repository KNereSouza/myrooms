import {
  type Friendship,
  type FriendsList,
  respondFriendRequestInputSchema,
  sendFriendRequestInputSchema,
  uuidSchema,
} from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { FriendsStore } from './friends-store';

export interface RequestResult {
  friendship: Friendship;
  /** `true` quando o pedido virou amizade na hora (o outro já tinha pedido). */
  accepted: boolean;
}

const notFound = () => new HttpError(404, 'USER_NOT_FOUND', 'usuário não encontrado');

/**
 * Decide o que fazer quando o par já tem linha: só um pedido pendente **do outro** pode ser
 * aceito pelo cruzamento; os demais casos viram o erro certo.
 */
function assertCanAccept(actorId: string, existing: Friendship): void {
  if (existing.status === 'blocked') {
    if (existing.requesterId === actorId) {
      throw new HttpError(409, 'USER_BLOCKED', 'você bloqueou este usuário');
    }
    throw notFound();
  }
  if (existing.status === 'accepted') {
    throw new HttpError(409, 'ALREADY_FRIENDS', 'vocês já são amigos');
  }
  if (existing.requesterId === actorId) {
    throw new HttpError(409, 'ALREADY_REQUESTED', 'pedido já enviado');
  }
}

/** Valida o corpo e acha o destinatário (nunca o próprio usuário). */
async function resolveTarget(store: FriendsStore, actorId: string, input: unknown) {
  const parsed = sendFriendRequestInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
  }
  const target = await store.findUserByEmail(parsed.data.addresseeEmail);
  if (!target) {
    throw notFound();
  }
  if (target.id === actorId) {
    throw new HttpError(400, 'CANNOT_ADD_SELF', 'você não pode adicionar a si mesmo');
  }
  return target;
}

const notVisible = () => new HttpError(404, 'NOT_FOUND', 'amizade não encontrada');

/**
 * Acha a linha para quem age. Terceiros e o usuário bloqueado recebem o mesmo 404: a rota não
 * revela que a linha existe nem que houve bloqueio.
 */
async function visibleRow(store: FriendsStore, actorId: string, rawId: string) {
  const id = uuidSchema.safeParse(rawId);
  if (!id.success) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'id inválido');
  }
  const row = await store.findById(id.data);
  const isParty = row && (row.requesterId === actorId || row.addresseeId === actorId);
  const hiddenByBlock = row?.status === 'blocked' && row.requesterId !== actorId;
  if (!row || !isParty || hiddenByBlock) {
    throw notVisible();
  }
  return row;
}

/** Aceitar e recusar valem só para pedido pendente e só para o destinatário. */
function assertAddresseeOfPending(actorId: string, row: Friendship): void {
  if (row.status !== 'pending') {
    throw new HttpError(409, 'NOT_PENDING', 'o pedido não está pendente');
  }
  if (row.addresseeId !== actorId) {
    throw new HttpError(403, 'FORBIDDEN', 'só quem recebeu o pedido pode responder');
  }
}

/**
 * Regras de amizade (spec `amigos-presenca.md`). Pedir amizade a quem não existe e a quem
 * bloqueou você responde igual, para a rota não revelar contas nem bloqueios.
 */
export function createFriendsService(deps: { store: FriendsStore }) {
  const { store } = deps;

  return {
    async request(actorId: string, input: unknown): Promise<RequestResult> {
      const target = await resolveTarget(store, actorId, input);

      // Duas voltas: se outro pedido do par entrar entre a leitura e a escrita, relemos.
      for (let attempt = 0; attempt < 2; attempt++) {
        const existing = await store.findPair(actorId, target.id);
        if (!existing) {
          const created = await store.insertPending(actorId, target.id);
          if (created) {
            return { friendship: created, accepted: false };
          }
          continue;
        }
        assertCanAccept(actorId, existing);
        // O outro já tinha pedido: os pedidos se cruzam e viram amizade.
        const accepted = await store.accept(existing.id);
        if (accepted) {
          return { friendship: accepted, accepted: true };
        }
      }
      throw new HttpError(409, 'CONFLICT', 'tente novamente');
    },

    /**
     * As quatro listas de quem pergunta. Quem foi bloqueado não vê a linha. A presença dos
     * amigos entra no passo 7; até lá todos vêm como `offline`.
     */
    async list(actorId: string): Promise<FriendsList> {
      const out: FriendsList = { friends: [], incoming: [], outgoing: [], blocked: [] };
      for (const { friendship, other } of await store.listFor(actorId)) {
        const view = { id: friendship.id, user: other, createdAt: friendship.createdAt };
        const mine = friendship.requesterId === actorId;
        if (friendship.status === 'accepted') {
          out.friends.push({ ...view, presence: 'offline' });
        } else if (friendship.status === 'pending') {
          (mine ? out.outgoing : out.incoming).push(view);
        } else if (mine) {
          out.blocked.push(view);
        }
      }
      return out;
    },

    /** `accept` e `block` devolvem a linha; `reject` apaga e devolve `null`. */
    async respond(actorId: string, rawId: string, input: unknown): Promise<Friendship | null> {
      const parsed = respondFriendRequestInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
      }
      const row = await visibleRow(store, actorId, rawId);
      switch (parsed.data.action) {
        case 'accept': {
          assertAddresseeOfPending(actorId, row);
          return store.accept(row.id) ?? Promise.reject(notVisible());
        }
        case 'reject': {
          assertAddresseeOfPending(actorId, row);
          if (!(await store.removePending(row.id))) {
            throw new HttpError(409, 'NOT_PENDING', 'o pedido não está pendente');
          }
          return null;
        }
        case 'block': {
          const otherId = row.requesterId === actorId ? row.addresseeId : row.requesterId;
          return store.block(row.id, actorId, otherId);
        }
      }
    },

    /** Desfaz amizade, cancela pedido enviado ou desbloqueia (o bloqueado nem enxerga a linha). */
    async remove(actorId: string, rawId: string): Promise<void> {
      const row = await visibleRow(store, actorId, rawId);
      await store.remove(row.id);
    },
  };
}

export type FriendsService = ReturnType<typeof createFriendsService>;

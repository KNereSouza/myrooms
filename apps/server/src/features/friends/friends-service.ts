import { type Friendship, sendFriendRequestInputSchema } from '@myrooms/shared-types';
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
  };
}

export type FriendsService = ReturnType<typeof createFriendsService>;

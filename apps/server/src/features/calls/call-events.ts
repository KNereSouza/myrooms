import { type ServerWsEvent, uuidSchema } from '@myrooms/shared-types';
import { WebhookReceiver } from 'livekit-server-sdk';
import { HttpError } from '../../shared/http/index';
import type { CallState } from './calls-state';

export interface CallEventsDeps {
  state: CallState;
  rooms: { memberIds(roomId: string): Promise<string[]> };
  /** Entrega um evento a todos os aparelhos de uma pessoa. */
  notify: (userId: string, event: ServerWsEvent) => void;
  apiKey: string;
  apiSecret: string;
}

/**
 * Trata os webhooks do LiveKit (spec `chamadas.md`, itens 12 a 20): confere a assinatura, ignora o que
 * não é de uma sala do app, guarda quem está na chamada e avisa os membros da sala.
 */
export function createCallEvents(deps: CallEventsDeps) {
  const { state, rooms, notify } = deps;
  const receiver = new WebhookReceiver(deps.apiKey, deps.apiSecret);

  const announce = (roomId: string, memberIds: string[], participants: string[]) => {
    const event: ServerWsEvent = { type: 'call.updated', roomId, participants };
    for (const id of memberIds) {
      notify(id, event);
    }
  };

  type Kind = 'participant_joined' | 'participant_left' | 'room_finished';
  const Kinds: readonly string[] = ['participant_joined', 'participant_left', 'room_finished'];

  const verify = async (rawBody: string, authorization: string | undefined) => {
    try {
      return await receiver.receive(rawBody, authorization);
    } catch {
      throw new HttpError(401, 'UNAUTHORIZED', 'assinatura inválida');
    }
  };

  /** A sala é do app, o evento é de um tipo que importa e (se for de pessoa) ela é membro. */
  const concerns = (kind: string, roomId: string, identity: string, memberIds: string[]) =>
    Kinds.includes(kind) &&
    memberIds.length > 0 &&
    (kind === 'room_finished' || memberIds.includes(identity)) &&
    roomId !== '';

  const apply = async (kind: Kind, roomId: string, identity: string): Promise<string[]> => {
    if (kind === 'participant_joined') {
      return state.join(roomId, identity);
    }
    if (kind === 'participant_left') {
      return state.leave(roomId, identity);
    }
    await state.clear(roomId);
    return [];
  };

  return {
    async handle(rawBody: string, authorization: string | undefined): Promise<void> {
      const event = await verify(rawBody, authorization);
      const roomId = event.room?.name ?? '';
      if (!uuidSchema.safeParse(roomId).success) {
        return;
      }
      const identity = event.participant?.identity ?? '';
      const memberIds = await rooms.memberIds(roomId);
      if (
        !concerns(event.event, roomId, identity, memberIds) ||
        !(await state.firstTime(event.id))
      ) {
        return;
      }
      announce(roomId, memberIds, await apply(event.event as Kind, roomId, identity));
    },
  };
}

export type CallEvents = ReturnType<typeof createCallEvents>;

import type { CallEndReason, ServerWsEvent } from '@myrooms/shared-types';
import type { CallsLiveKit } from './calls-service';
import type { CallState } from './calls-state';

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 200;

export interface CallEnderDeps {
  state: Pick<CallState, 'participants' | 'clear'>;
  livekit: Pick<CallsLiveKit, 'endRoom'>;
  notify: (userId: string, event: ServerWsEvent) => void;
  logger: { error: (fields: object, message: string) => void };
  /** Pausa entre tentativas (os testes zeram). */
  retryDelayMs?: number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Encerra a chamada de uma sala quando a chave muda ou a sala some (spec `chamadas.md`, itens 24 a
 * 28). Só mexe no LiveKit se há chamada ativa. Se o LiveKit falhar 3 vezes, **não lança** (a operação
 * da sala já aconteceu, como em `purgeFiles`): o erro vai para o log e os membros são avisados.
 */
export function createCallEnder(deps: CallEnderDeps) {
  const { state, livekit, notify, logger } = deps;
  const delay = deps.retryDelayMs ?? RETRY_DELAY_MS;

  const endWithRetries = async (roomId: string): Promise<void> => {
    for (let attempt = 1; ; attempt++) {
      try {
        await livekit.endRoom(roomId);
        return;
      } catch (err) {
        if (attempt === ATTEMPTS) {
          logger.error({ roomId, err }, 'não consegui encerrar a chamada no LiveKit');
          return;
        }
        await sleep(delay);
      }
    }
  };

  return async (roomId: string, memberIds: string[], reason: CallEndReason): Promise<void> => {
    if ((await state.participants(roomId)).length === 0) {
      return;
    }
    await endWithRetries(roomId);
    await state.clear(roomId);
    for (const userId of memberIds) {
      notify(userId, { type: 'call.ended', roomId, reason });
    }
  };
}

export type CallEnder = ReturnType<typeof createCallEnder>;

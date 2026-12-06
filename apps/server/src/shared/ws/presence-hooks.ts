import type { ServerWsEvent, SettablePresence } from '@myrooms/shared-types';

/**
 * O que o gateway chama quando a conexão de um usuário muda. A regra de quem recebe a presença
 * (amigos) vive na feature `friends`; o gateway só avisa os momentos.
 */
export interface PresenceHooks {
  /** Nova conexão. `first`: era a primeira do usuário. `send` fala só com esta conexão. */
  connected(
    userId: string,
    ctx: { first: boolean; send: (event: ServerWsEvent) => void },
  ): Promise<void>;
  /** `ping` do cliente: renova o prazo sem mudar o status. */
  heartbeat(userId: string): Promise<void>;
  /** O cliente escolheu `online` ou `away`. */
  set(userId: string, status: SettablePresence): Promise<void>;
  /** Conexão fechada. `last`: era a última do usuário. */
  disconnected(userId: string, ctx: { last: boolean }): Promise<void>;
}

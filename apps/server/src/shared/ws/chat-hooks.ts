import type { SendMessageInput, ServerWsEvent } from '@myrooms/shared-types';

/**
 * O que o gateway chama quando chega um evento de chat. As regras (membro, versão, amizade, limite)
 * vivem na feature `messages`; o gateway só valida o formato e repassa.
 */
export interface ChatHooks {
  /** `message.send`. Devolve o evento de erro para quem enviou, ou `null` se deu certo. */
  send(userId: string, input: SendMessageInput): Promise<ServerWsEvent | null>;
}

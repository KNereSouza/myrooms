import type { StoreApi } from 'zustand/vanilla';
import type { AttachmentRef } from './attachments';
import type { Pending } from './chat-helpers';
import type { ChatDeps, ChatMessage, ChatState, OutgoingFile, RoomView } from './chat-types';

/**
 * O que as partes do chat compartilham: as dependências, o acesso ao estado e os mapas que ficam
 * **fora** do estado (RoomKeys, envios em andamento, FileKeys). Tudo isso só vive em memória e é
 * esquecido pelo `lock`.
 */
export interface ChatContext {
  deps: ChatDeps;
  api: ChatDeps['api'];
  set: StoreApi<ChatState>['setState'];
  get: StoreApi<ChatState>['getState'];
  newId: () => string;
  keyring: Map<string, CryptoKey>;
  typingTimers: Map<string, ReturnType<typeof setTimeout>>;
  lastTypingSent: Map<string, number>;
  /** Envios em andamento, para reenviar (STALE_KEY_VERSION, tentar de novo). */
  pending: Map<string, Pending>;
  /** Arquivos a enviar, guardados até a mensagem ser confirmada (para o "tentar de novo"). */
  outbox: Map<string, { roomId: string; file: OutgoingFile }>;
  /** FileKey e dados de cada anexo recebido, por id da mensagem. Só em memória; some no `lock`. */
  files: Map<string, AttachmentRef>;
  downloading: Set<string>;
  /** Ids enviados e ainda sem resposta, na ordem: o `error` do servidor vale para o primeiro. */
  unacked: string[];
  patchView: (
    roomId: string,
    patch: Partial<RoomView> | ((v: RoomView) => Partial<RoomView>),
  ) => void;
  patchMessage: (roomId: string, id: string, patch: Partial<ChatMessage>) => void;
}

export function createChatContext(
  deps: ChatDeps,
  set: ChatContext['set'],
  get: ChatContext['get'],
): ChatContext {
  const patchView: ChatContext['patchView'] = (
    roomId: string,
    patch: Partial<RoomView> | ((v: RoomView) => Partial<RoomView>),
  ) =>
    set((s) => {
      const view = s.views[roomId];
      if (!view) {
        return s;
      }
      const next = typeof patch === 'function' ? patch(view) : patch;
      return { views: { ...s.views, [roomId]: { ...view, ...next } } };
    });

  const patchMessage: ChatContext['patchMessage'] = (
    roomId: string,
    id: string,
    patch: Partial<ChatMessage>,
  ) =>
    patchView(roomId, (v) => ({
      messages: v.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));

  return {
    deps,
    api: deps.api,
    set,
    get,
    newId: deps.uuid ?? (() => crypto.randomUUID()),
    keyring: new Map(),
    typingTimers: new Map(),
    lastTypingSent: new Map(),
    pending: new Map(),
    outbox: new Map(),
    files: new Map(),
    downloading: new Set(),
    unacked: [],
    patchView,
    patchMessage,
  };
}

import type { CallToken, ServerWsEvent } from '@myrooms/shared-types';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { CallsApi } from '../api/calls-api';
import type {
  CallTransport,
  MediaOutcome,
  ScreenOutcome,
  TransportEvent,
  TransportParticipant,
} from './call-transport';

export type CallStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'ended';

/** Quem está na chamada, com o nome pelos membros da sala (a pessoa que eu sou vem primeiro). */
export interface CallParticipantRow extends TransportParticipant {
  name: string;
  self: boolean;
}

export interface CallStoreState {
  status: CallStatus;
  roomId: string | null;
  /** Texto fixo da tela: o fim da chamada, uma falha ou "reconectando...". */
  message: string | null;
  /** Mostrar `[entrar de novo]`. */
  canRejoin: boolean;
  participants: CallParticipantRow[];
  microphone: boolean;
  camera: boolean;
  screen: boolean;
  screenSupported: boolean;
  /** Aviso passageiro (permissão negada, outra chamada em curso...). */
  notice: string | null;
  /** Quem está em chamada em cada sala (ids), de `GET /api/calls/active` e `call.updated`. */
  active: Record<string, string[]>;
  join(roomId: string): Promise<void>;
  leave(): Promise<void>;
  /** Fecha a tela de uma chamada que acabou (`[fechar]`); em chamada, não faz nada. */
  dismiss(): void;
  toggleMicrophone(): Promise<void>;
  toggleCamera(): Promise<void>;
  toggleScreen(): Promise<void>;
  loadActive(): Promise<void>;
  handleEvent(event: ServerWsEvent): void;
  /** Cofre trancado ou sair da conta: desconecta e esquece tudo. */
  lock(): void;
}

export interface CallStoreDeps {
  api: CallsApi;
  transport: CallTransport;
  /** A chave da chamada da versão atual da sala e a recarga da sala (o `chat-store` entrega as duas). */
  keys: {
    callKey(roomId: string): Promise<{ keyVersion: number; key: Uint8Array<ArrayBuffer> } | null>;
    refreshRoom(roomId: string): Promise<boolean>;
  };
  selfId(): string | null;
  /** Nome de exibição de um membro da sala. */
  name(roomId: string, userId: string): string;
}

const RECONNECT_LIMIT_MS = 30_000;

const MESSAGES = {
  needVault: 'abra a sala e destranque o cofre para entrar.',
  unprotected: 'não deu para proteger a chamada.',
  notConnected: 'não deu para conectar à chamada.',
  stale: 'a sala mudou. tente de novo.',
  generic: 'não deu para entrar na chamada.',
  reconnecting: 'reconectando...',
  dropped: 'a conexão caiu.',
  lost: 'a chamada caiu.',
  duplicate: 'você entrou em outro aparelho.',
  keyRotated: 'a chave da sala mudou. entre de novo.',
  roomDeleted: 'o grupo foi excluído.',
  alreadyInCall: 'você já está em uma chamada.',
  noScreen: 'compartilhar a tela não está disponível neste aparelho.',
} as const;

const TOKEN_MESSAGES: Record<number, string> = {
  401: 'sua sessão expirou. entre de novo.',
  403: 'vocês não são mais amigos.',
  404: 'essa sala não existe mais.',
  429: 'muitos pedidos. espere um instante.',
  503: 'as chamadas estão indisponíveis agora.',
};
const OFFLINE = 'sem conexão. tente de novo.';

const tokenMessage = (status: number | null): string =>
  status === null ? OFFLINE : (TOKEN_MESSAGES[status] ?? MESSAGES.generic);

const NOTICES = {
  microphone: {
    denied: 'microfone bloqueado. libere o acesso nas configurações do sistema e tente de novo.',
    error: 'não deu para mudar o microfone.',
  },
  camera: {
    denied: 'câmera bloqueada. libere o acesso nas configurações do sistema e tente de novo.',
    error: 'não deu para mudar a câmera.',
  },
  screen: {
    denied: 'tela bloqueada. libere o acesso nas configurações do sistema e tente de novo.',
    error: 'não deu para compartilhar a tela.',
  },
} as const;

/** Compartilhamento que começou só com vídeo: o motivo de não ter o áudio do sistema. */
const SCREEN_VIDEO_ONLY = {
  'ok-without-system-audio': 'sem áudio do sistema.',
  'ok-audio-unconfirmed': 'sem áudio do sistema: não deu para separar a voz da chamada. use fones.',
} as const;

const without = (active: Record<string, string[]>, roomId: string): Record<string, string[]> =>
  Object.fromEntries(Object.entries(active).filter(([id]) => id !== roomId));

/** O token da versão atual da chave; uma versão velha pede recarga (`STALE`) na 1ª vez e falha na 2ª. */
async function requestToken(
  api: CallsApi,
  roomId: string,
  keyVersion: number,
  retry: boolean,
): Promise<CallToken | string | typeof STALE> {
  const token = await api.token(roomId, keyVersion);
  if (!token.ok && token.code === 'STALE_KEY_VERSION') {
    return retry ? MESSAGES.stale : STALE;
  }
  if (!token.ok || token.data === null) {
    return tokenMessage(token.ok ? 500 : token.status);
  }
  return token.data;
}

type ActiveEvent = Extract<ServerWsEvent, { type: 'call.updated' | 'call.ended' }>;

/** A lista de quem está em chamada depois de um evento: `call.ended` ou lista vazia tiram a sala. */
function activeAfter(active: Record<string, string[]>, event: ActiveEvent) {
  const rest = without(active, event.roomId);
  return event.type === 'call.updated' && event.participants.length > 0
    ? { ...rest, [event.roomId]: event.participants }
    : rest;
}

const IN_CALL: readonly CallStatus[] = ['connecting', 'connected', 'reconnecting'];

const REST = {
  status: 'idle',
  roomId: null,
  message: null,
  canRejoin: false,
  participants: [],
  microphone: false,
  camera: false,
  screen: false,
  notice: null,
} as const satisfies Partial<CallStoreState>;

const STALE = Symbol('stale');

type JoinResult =
  | { done: true }
  | { done: false; message: string }
  | { done: false; aborted: true };
const ABORTED: JoinResult = { done: false, aborted: true };
const failed = (message: string): JoinResult => ({ done: false, message });

/**
 * A regra da chamada no cliente (spec `chamadas.md`, itens 34 a 51), sem WebRTC: a mídia fica atrás
 * de `CallTransport`. Ordem inegociável ao entrar: token, chave derivada, **E2EE ligado**, só então
 * conectar. A chave passa pelo transporte uma vez e é zerada; nada (chave, token) fica no estado.
 */
export function createCallStore(deps: CallStoreDeps): StoreApi<CallStoreState> {
  const { api, transport, keys } = deps;
  let session = 0;
  let unsubscribe: (() => void) | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  return createStore<CallStoreState>((set, get) => {
    const clearTimer = () => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    /** Encerra a sessão local (invalida um `join` em andamento) e volta ao estado dado. */
    const reset = (patch: Partial<CallStoreState> = {}) => {
      session++;
      clearTimer();
      unsubscribe?.();
      unsubscribe = null;
      set({ ...REST, ...patch });
    };

    /** Termina com mensagem (a sala fica guardada para o `[entrar de novo]`) e solta a mídia. */
    const end = async (message: string, canRejoin: boolean) => {
      const { roomId } = get();
      reset({ status: 'ended', roomId, message, canRejoin });
      await transport.disconnect();
    };

    const rows = (roomId: string, list: TransportParticipant[]): CallParticipantRow[] => {
      const self = deps.selfId();
      return list
        .map((p) => ({ ...p, name: deps.name(roomId, p.id), self: p.id === self }))
        .sort((a, b) => Number(b.self) - Number(a.self));
    };

    const onReconnecting = () => {
      reconnectTimer ??= setTimeout(() => void end(MESSAGES.dropped, true), RECONNECT_LIMIT_MS);
      set({ status: 'reconnecting', message: MESSAGES.reconnecting });
    };

    const onDisconnected = (reason: 'duplicate' | 'lost') => {
      const duplicate = reason === 'duplicate';
      void end(duplicate ? MESSAGES.duplicate : MESSAGES.lost, !duplicate);
    };

    const onTransport = (event: TransportEvent) => {
      const { roomId } = get();
      switch (event.type) {
        case 'participants':
          set({ participants: rows(roomId as string, event.participants) });
          break;
        case 'reconnecting':
          onReconnecting();
          break;
        case 'reconnected':
          clearTimer();
          set({ status: 'connected', message: null });
          break;
        case 'disconnected':
          onDisconnected(event.reason);
          break;
        case 'screen-ended':
          set({ screen: false });
          break;
      }
    };

    /** E2EE ligado **antes** de conectar; se a sessão acabou no meio, solta a conexão. */
    const startTransport = async (
      mine: number,
      key: Uint8Array,
      target: CallToken,
    ): Promise<JoinResult> => {
      const protectedCall = await transport.enableE2ee(key);
      if (session !== mine) {
        return ABORTED;
      }
      if (!protectedCall) {
        return failed(MESSAGES.unprotected);
      }
      const connected = await transport.connect({ url: target.url, token: target.token });
      if (session !== mine) {
        await transport.disconnect();
        return ABORTED;
      }
      return connected ? { done: true } : failed(MESSAGES.notConnected);
    };

    const attempt = async (roomId: string, mine: number, retry: boolean): Promise<JoinResult> => {
      const material = await keys.callKey(roomId);
      if (!material) {
        return failed(MESSAGES.needVault);
      }
      try {
        const token = await requestToken(api, roomId, material.keyVersion, retry);
        if (session !== mine) {
          return ABORTED;
        }
        if (token === STALE) {
          await keys.refreshRoom(roomId);
          return attempt(roomId, mine, true);
        }
        return typeof token === 'string'
          ? failed(token)
          : await startTransport(mine, material.key, token);
      } finally {
        material.key.fill(0);
      }
    };

    /** Aplica o resultado de um pedido de microfone, câmera ou tela. */
    const applyMedia = (
      kind: keyof typeof NOTICES,
      next: boolean,
      outcome: MediaOutcome | ScreenOutcome,
    ) => {
      if (outcome === 'ok') {
        set({ [kind]: next, notice: null });
      } else if (outcome === 'ok-without-system-audio' || outcome === 'ok-audio-unconfirmed') {
        set({ [kind]: next, notice: SCREEN_VIDEO_ONLY[outcome] });
      } else if (outcome !== 'cancelled') {
        set({ notice: NOTICES[kind][outcome] });
      }
    };

    const toggle = (kind: 'microphone' | 'camera') => async () => {
      if (get().status !== 'connected') {
        return;
      }
      const next = !get()[kind];
      const outcome = await (kind === 'microphone'
        ? transport.setMicrophone(next)
        : transport.setCamera(next));
      applyMedia(kind, next, outcome);
    };

    return {
      ...REST,
      screenSupported: transport.screenSupported,
      active: {},

      async join(roomId) {
        const current = get();
        if (IN_CALL.includes(current.status)) {
          if (current.roomId !== roomId) {
            set({ notice: MESSAGES.alreadyInCall });
          }
          return;
        }
        reset({ status: 'connecting', roomId });
        const mine = session;
        unsubscribe = transport.subscribe(onTransport);

        const result = await attempt(roomId, mine, false);
        if (result.done) {
          set({ status: 'connected' });
          applyMedia('microphone', true, await transport.setMicrophone(true));
        } else if (!('aborted' in result)) {
          await end(result.message, true);
        }
      },

      async leave() {
        if (IN_CALL.includes(get().status)) {
          reset();
          await transport.disconnect();
        }
      },

      dismiss() {
        if (get().status === 'ended') {
          reset();
        }
      },

      toggleMicrophone: toggle('microphone'),
      toggleCamera: toggle('camera'),

      async toggleScreen() {
        if (get().status !== 'connected') {
          return;
        }
        if (!transport.screenSupported) {
          set({ notice: MESSAGES.noScreen });
        } else if (get().screen) {
          await transport.stopScreen();
          set({ screen: false });
        } else {
          applyMedia('screen', true, await transport.startScreen());
        }
      },

      async loadActive() {
        const result = await api.active();
        if (result.ok && result.data) {
          set({
            active: Object.fromEntries(result.data.calls.map((c) => [c.roomId, c.participants])),
          });
        }
      },

      handleEvent(event) {
        if (event.type !== 'call.updated' && event.type !== 'call.ended') {
          return;
        }
        set({ active: activeAfter(get().active, event) });
        if (
          event.type === 'call.ended' &&
          IN_CALL.includes(get().status) &&
          get().roomId === event.roomId
        ) {
          const rotated = event.reason === 'key_rotated';
          void end(rotated ? MESSAGES.keyRotated : MESSAGES.roomDeleted, rotated);
        }
      },

      lock() {
        const inCall = IN_CALL.includes(get().status);
        reset({ active: {} });
        if (inCall) {
          void transport.disconnect();
        }
      },
    };
  });
}

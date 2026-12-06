import {
  applyServerEvent,
  type Friendship,
  type FriendsList,
  type FriendsState,
  friendErrorMessage,
  initialFriendsState,
  loadFriends,
  type RespondFriendRequestInput,
  type ServerWsEvent,
} from '@myrooms/shared-types';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ApiResult } from '../../../../main/bridge-types';

/** O que a store usa da ponte `window.myrooms.friends` (injetado para testar sem Electron). */
export interface FriendsApi {
  list(): Promise<ApiResult<FriendsList | null>>;
  request(email: string): Promise<ApiResult<Friendship | null>>;
  respond(
    id: string,
    action: RespondFriendRequestInput['action'],
  ): Promise<ApiResult<Friendship | null>>;
  remove(id: string): Promise<ApiResult<null>>;
}

export interface FriendsStoreState {
  friends: FriendsState;
  /** A lista já veio ao menos uma vez. */
  loaded: boolean;
  /** A conexão em tempo real está aberta. */
  connected: boolean;
  /** Mensagem da última falha ao carregar a lista. */
  error: string | null;
  /** Carrega a lista; chamadas simultâneas dividem a mesma ida ao servidor. */
  load(): Promise<void>;
  /** Carrega de novo, mesmo com outra em andamento (depois de uma ação). A mais nova vence. */
  reload(): Promise<void>;
  /** Cada ação devolve `null` se deu certo ou a mensagem do erro (para a tela mostrar). */
  request(email: string): Promise<string | null>;
  respond(id: string, action: RespondFriendRequestInput['action']): Promise<string | null>;
  remove(id: string): Promise<string | null>;
  handleEvent(event: ServerWsEvent): void;
  setConnected(up: boolean): void;
}

/**
 * Estado de amigos e presença do desktop. A regra de estado é pura (`@myrooms/shared-types`); esta
 * store só junta a rede (ponte do main) com ela e guarda mensagens de erro prontas para a tela.
 */
export function createFriendsStore(api: FriendsApi): StoreApi<FriendsStoreState> {
  let inflight: Promise<void> | null = null;
  let latest = 0;

  return createStore<FriendsStoreState>((set, get) => {
    const fetchList = async (): Promise<void> => {
      const seq = ++latest;
      const result = await api.list();
      if (seq !== latest) {
        return; // uma carga mais nova já saiu: esta resposta é velha
      }
      if (result.ok && result.data) {
        set({ friends: loadFriends(result.data), loaded: true, error: null });
      } else if (!result.ok) {
        set({ error: friendErrorMessage(result) });
      }
    };

    const run = (): Promise<void> => {
      const mine: Promise<void> = fetchList().finally(() => {
        if (inflight === mine) {
          inflight = null;
        }
      });
      inflight = mine;
      return mine;
    };

    /** Roda a chamada e, se deu certo, recarrega a lista. */
    const act = async (call: () => Promise<ApiResult<unknown>>): Promise<string | null> => {
      const result = await call();
      if (!result.ok) {
        return friendErrorMessage(result);
      }
      await get().reload();
      return null;
    };

    return {
      friends: initialFriendsState,
      loaded: false,
      connected: false,
      error: null,
      load: () => inflight ?? run(),
      reload: () => run(),
      request: (email) => act(() => api.request(email)),
      respond: (id, action) => act(() => api.respond(id, action)),
      remove: (id) => act(() => api.remove(id)),
      handleEvent(event) {
        const next = applyServerEvent(get().friends, event);
        set({ friends: next.state });
        if (next.refetch) {
          void get().reload();
        }
      },
      setConnected(up) {
        set({ connected: up });
        if (up) {
          // Sempre fresco: uma carga em andamento pode ser de antes da queda.
          void get().reload();
        }
      },
    };
  });
}

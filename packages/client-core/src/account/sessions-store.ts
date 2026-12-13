import {
  type AccountSession,
  accountErrorMessage,
  type ChangeVaultInput,
  type RevokeOthersResult,
} from '@myrooms/shared-types';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ApiResult } from '../api/api-result';

/** O que a store usa de `/api/account` (e da troca do cofre): injetado para testar sem rede. */
export interface AccountApi {
  listSessions(): Promise<ApiResult<AccountSession[] | null>>;
  revokeSession(id: string): Promise<ApiResult<null>>;
  revokeOthers(): Promise<ApiResult<RevokeOthersResult | null>>;
  changeVault(input: ChangeVaultInput): Promise<ApiResult<null>>;
}

export interface SessionsState {
  sessions: AccountSession[];
  /** A lista já veio ao menos uma vez. */
  loaded: boolean;
  /** Mensagem da última falha ao carregar. */
  error: string | null;
  load(): Promise<void>;
  /** `null` se deu certo ou a mensagem do erro (para a tela mostrar). */
  revoke(id: string): Promise<string | null>;
  revokeOthers(): Promise<{ revoked: number; error: string | null }>;
}

/** Sessões ativas da conta. A regra mora no servidor; aqui só rede, ordem das respostas e mensagens. */
export function createSessionsStore(api: AccountApi): StoreApi<SessionsState> {
  let latest = 0;

  return createStore<SessionsState>((set, get) => ({
    sessions: [],
    loaded: false,
    error: null,
    async load() {
      const seq = ++latest;
      const result = await api.listSessions();
      if (seq !== latest) {
        return; // uma carga mais nova já saiu: esta resposta é velha
      }
      if (result.ok && result.data) {
        set({ sessions: result.data, loaded: true, error: null });
      } else if (!result.ok) {
        set({ error: accountErrorMessage(result) });
      }
    },
    async revoke(id) {
      const result = await api.revokeSession(id);
      if (result.ok) {
        await get().load();
        return null;
      }
      if (result.status === 404) {
        await get().load(); // a sessão já não existe: a lista precisa refletir isso
      }
      return accountErrorMessage(result);
    },
    async revokeOthers() {
      const result = await api.revokeOthers();
      if (!result.ok) {
        return { revoked: 0, error: accountErrorMessage(result) };
      }
      await get().load();
      return { revoked: result.data?.revoked ?? 0, error: null };
    },
  }));
}

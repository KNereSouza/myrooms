import {
  type ActiveCalls,
  activeCallsSchema,
  type CallToken,
  callTokenInputSchema,
  callTokenSchema,
} from '@myrooms/shared-types';
import { apiCall } from './api-call';
import type { ApiResult } from './api-result';

/** O que o `createCallStore` usa da API de chamadas (injetado para testar sem rede). */
export interface CallsApi {
  token(roomId: string, keyVersion: number): Promise<ApiResult<CallToken | null>>;
  active(): Promise<ApiResult<ActiveCalls | null>>;
}

export interface CallsApiOptions {
  fetch: typeof fetch;
  /** `http(s)://host` da API, sem barra final. */
  baseUrl: string;
  /** Cookie da sessão (lido a cada chamada). */
  getCookie: () => string | Promise<string>;
}

/** Cliente de `/api/calls/*` para desktop e mobile. Nunca lança; valida entrada e resposta. */
export function createCallsApi(opts: CallsApiOptions): CallsApi {
  return {
    async token(roomId, keyVersion) {
      const body = callTokenInputSchema.safeParse({ roomId, keyVersion });
      if (!body.success) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR' };
      }
      return apiCall(
        opts.fetch,
        `${opts.baseUrl}/api/calls/token`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: await opts.getCookie() },
          body: JSON.stringify(body.data),
        },
        callTokenSchema,
      );
    },

    async active() {
      return apiCall(
        opts.fetch,
        `${opts.baseUrl}/api/calls/active`,
        { method: 'GET', headers: { cookie: await opts.getCookie() } },
        activeCallsSchema,
      );
    },
  };
}

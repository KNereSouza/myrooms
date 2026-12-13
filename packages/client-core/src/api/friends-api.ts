import {
  friendshipSchema,
  friendsListSchema,
  respondFriendRequestInputSchema,
  sendFriendRequestInputSchema,
  uuidSchema,
} from '@myrooms/shared-types';
import type { FriendsApi } from '../friends/friends-store';
import { apiCall } from './api-call';

export interface FriendsApiOptions {
  fetch: typeof fetch;
  /** `http(s)://host` da API, sem barra final. */
  baseUrl: string;
  /** Cookie da sessão (lido a cada chamada). Cada app sabe de onde vem (main do Electron, SecureStore). */
  getCookie: () => string | Promise<string>;
}

/** Entrada recusada no aparelho, antes de gastar rede: o mesmo `400` que o servidor daria. */
const invalid = () =>
  Promise.resolve({ ok: false as const, status: 400, code: 'VALIDATION_ERROR' });

/**
 * Cliente de `/api/friends/*` para desktop e mobile. Valida a entrada e a resposta com os schemas
 * do contrato (`@myrooms/shared-types`); a regra mora no servidor.
 */
export function createFriendsApi(opts: FriendsApiOptions): FriendsApi {
  const call = async <T>(
    path: string,
    method: string,
    body: unknown,
    schema: Parameters<typeof apiCall<T>>[3],
  ) =>
    apiCall(
      opts.fetch,
      `${opts.baseUrl}/api/friends${path}`,
      {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          cookie: await opts.getCookie(),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      schema,
    );

  return {
    list: () => call('', 'GET', undefined, friendsListSchema),

    request(email) {
      const body = sendFriendRequestInputSchema.safeParse({ addresseeEmail: email });
      return body.success ? call('/requests', 'POST', body.data, friendshipSchema) : invalid();
    },

    respond(id, action) {
      const ok = uuidSchema.safeParse(id).success;
      const body = respondFriendRequestInputSchema.safeParse({ action });
      return ok && body.success ? call(`/${id}`, 'PATCH', body.data, friendshipSchema) : invalid();
    },

    remove(id) {
      return uuidSchema.safeParse(id).success
        ? call(`/${id}`, 'DELETE', undefined, null)
        : invalid();
    },
  };
}

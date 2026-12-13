import {
  accountSessionListSchema,
  type ChangeVaultInput,
  changeVaultInputSchema,
  revokeOthersResultSchema,
} from '@myrooms/shared-types';
import type { AccountApi } from '../account/sessions-store';
import { apiCall } from './api-call';
import type { FriendsApiOptions } from './friends-api';

/** Mesmas opções do cliente de amigos: `fetch`, URL base e de onde vem o cookie. */
export type AccountApiOptions = FriendsApiOptions;

/** Entrada recusada no aparelho, antes de gastar rede: o mesmo `400` que o servidor daria. */
const invalid = () =>
  Promise.resolve({ ok: false as const, status: 400, code: 'VALIDATION_ERROR' });

/**
 * Cliente de `/api/account/*` e da troca do cofre, para desktop e mobile. Valida entrada e resposta
 * com os schemas do contrato (`@myrooms/shared-types`).
 */
export function createAccountApi(opts: AccountApiOptions): AccountApi {
  const call = async <T>(
    path: string,
    method: string,
    body: unknown,
    schema: Parameters<typeof apiCall<T>>[3],
  ) =>
    apiCall(
      opts.fetch,
      `${opts.baseUrl}${path}`,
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
    listSessions: () => call('/api/account/sessions', 'GET', undefined, accountSessionListSchema),

    revokeSession(id) {
      return id === ''
        ? invalid()
        : call(`/api/account/sessions/${encodeURIComponent(id)}`, 'DELETE', undefined, null);
    },

    revokeOthers: () =>
      call('/api/account/sessions', 'DELETE', undefined, revokeOthersResultSchema),

    changeVault(input: ChangeVaultInput) {
      const body = changeVaultInputSchema.safeParse(input);
      return body.success ? call('/api/users/me/vault', 'PUT', body.data, null) : invalid();
    },
  };
}

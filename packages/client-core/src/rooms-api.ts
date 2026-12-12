import {
  type ChangeMembersInput,
  type CreateRoomInput,
  changeMembersInputSchema,
  createRoomInputSchema,
  type MessagesPage,
  messagesPageSchema,
  type RoomDetail,
  type RoomSummary,
  roomDetailSchema,
  roomListSchema,
  uuidSchema,
} from '@myrooms/shared-types';
import { apiCall } from './api-call';
import type { ApiResult } from './api-result';

/** O que o store de chat usa de `/api/rooms/*` (injetado para testar sem rede). */
export interface RoomsApi {
  list(): Promise<ApiResult<RoomSummary[] | null>>;
  open(id: string): Promise<ApiResult<RoomDetail | null>>;
  create(input: CreateRoomInput): Promise<ApiResult<RoomDetail | null>>;
  changeMembers(id: string, input: ChangeMembersInput): Promise<ApiResult<null>>;
  /** Exclui o grupo (só o admin). */
  remove(id: string): Promise<ApiResult<null>>;
  markRead(id: string): Promise<ApiResult<null>>;
  history(
    id: string,
    query: { before?: string; limit?: number },
  ): Promise<ApiResult<MessagesPage | null>>;
}

export interface RoomsApiOptions {
  fetch: typeof fetch;
  /** `http(s)://host` da API, sem barra final. */
  baseUrl: string;
  /** Cookie da sessão (lido a cada chamada). */
  getCookie: () => string | Promise<string>;
}

/** Entrada recusada no aparelho, antes de gastar rede: o mesmo `400` que o servidor daria. */
const invalid = () =>
  Promise.resolve({ ok: false as const, status: 400, code: 'VALIDATION_ERROR' });

/**
 * Cliente de `/api/rooms/*` para desktop e mobile. Valida a entrada e a resposta com os schemas do
 * contrato (`@myrooms/shared-types`); a regra mora no servidor.
 */
export function createRoomsApi(opts: RoomsApiOptions): RoomsApi {
  const call = async <T>(
    path: string,
    method: string,
    body: unknown,
    schema: Parameters<typeof apiCall<T>>[3],
  ) =>
    apiCall(
      opts.fetch,
      `${opts.baseUrl}/api/rooms${path}`,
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
  const validId = (id: string) => uuidSchema.safeParse(id).success;

  return {
    list: () => call('', 'GET', undefined, roomListSchema),

    open: (id) => (validId(id) ? call(`/${id}`, 'GET', undefined, roomDetailSchema) : invalid()),

    create(input) {
      const body = createRoomInputSchema.safeParse(input);
      return body.success ? call('', 'POST', body.data, roomDetailSchema) : invalid();
    },

    changeMembers(id, input) {
      const body = changeMembersInputSchema.safeParse(input);
      return validId(id) && body.success
        ? call(`/${id}/members`, 'PUT', body.data, null)
        : invalid();
    },

    remove: (id) => (validId(id) ? call(`/${id}`, 'DELETE', undefined, null) : invalid()),

    markRead: (id) => (validId(id) ? call(`/${id}/read`, 'PUT', undefined, null) : invalid()),

    history(id, query) {
      if (!validId(id)) {
        return invalid();
      }
      const params = new URLSearchParams();
      if (query.before) {
        params.set('before', query.before);
      }
      if (query.limit) {
        params.set('limit', String(query.limit));
      }
      const qs = params.size > 0 ? `?${params.toString()}` : '';
      return call(`/${id}/messages${qs}`, 'GET', undefined, messagesPageSchema);
    },
  };
}

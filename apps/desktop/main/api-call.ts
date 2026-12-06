import { apiErrorSchema } from '@myrooms/shared-types';
import type { z } from 'zod';
import type { ApiResult } from './bridge-types';

/**
 * Uma chamada à API feita pelo main (que guarda o cookie de sessão). Valida a resposta com o schema
 * do contrato (`null` = esperamos `204` sem corpo) e nunca lança: falha vira `{ ok: false }` com o
 * `status` (nulo = sem rede ou resposta fora do contrato) e o `code` do erro, se a API mandou um.
 */
export async function apiCall<T>(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  schema: z.ZodType<T> | null,
): Promise<ApiResult<T | null>> {
  try {
    const res = await fetchFn(url, init);
    if (!res.ok) {
      const body = apiErrorSchema.safeParse(await res.json().catch(() => null));
      return body.success
        ? { ok: false, status: res.status, code: body.data.error.code }
        : { ok: false, status: res.status };
    }
    if (schema === null || res.status === 204) {
      return { ok: true, data: null };
    }
    const parsed = schema.safeParse(await res.json());
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, status: null };
  } catch {
    return { ok: false, status: null };
  }
}

/** `http(s)://host` da API → `ws(s)://host/ws`. */
export function toWebSocketUrl(apiUrl: string): string {
  const url = new URL('/ws', apiUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

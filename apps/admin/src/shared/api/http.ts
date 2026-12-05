import { apiErrorSchema } from '@myrooms/shared-types';
import type { z } from 'zod';
import { API_URL } from './config';

/** Falha de uma chamada à API, com o `code` e a mensagem do formato de erro padrão. */
export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function toError(res: Response): Promise<ApiRequestError> {
  const parsed = apiErrorSchema.safeParse(await res.json().catch(() => null));
  if (parsed.success) {
    return new ApiRequestError(res.status, parsed.data.error.code, parsed.data.error.message);
  }
  return new ApiRequestError(res.status, 'HTTP_ERROR', `erro ${res.status}`);
}

/**
 * Chamada autenticada (cookie de sessão) à API. Valida a resposta com `schema`; sem schema,
 * espera corpo vazio (204). Lança `ApiRequestError` em qualquer status de erro.
 */
export async function apiRequest<T>(
  path: string,
  init: { method?: string; body?: unknown },
  schema?: z.ZodType<T>,
): Promise<T | undefined> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    credentials: 'include',
    ...(init.body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) }),
  });
  if (!res.ok) {
    throw await toError(res);
  }
  return schema ? schema.parse(await res.json()) : undefined;
}

/** Resultado de uma chamada à API: `status` nulo = sem rede; `code` = código do erro da API. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null; code?: string };

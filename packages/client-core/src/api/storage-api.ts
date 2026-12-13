import { presignedUrlSchema, presignInputSchema } from '@myrooms/shared-types';
import type { StorageApi } from '../chat/attachments';
import { apiCall } from './api-call';

export interface StorageApiOptions {
  fetch: typeof fetch;
  /** `fetch` dos blobs (direto no bucket, **sem** cookie). Padrão: o mesmo `fetch`. */
  transferFetch?: typeof fetch;
  /** `http(s)://host` da API, sem barra final. */
  baseUrl: string;
  /** Cookie da sessão (lido a cada chamada). */
  getCookie: () => string | Promise<string>;
}

/**
 * Cliente de `/api/storage/presign` e do bucket para desktop e mobile. O pedido vai para a API com
 * o cookie; o `PUT`/`GET` do blob vai **direto** ao bucket pela URL assinada, sem credenciais
 * nossas. Nunca lança: falha vira `false`, status ou `{ ok: false }`.
 */
export function createStorageApi(opts: StorageApiOptions): StorageApi {
  const transfer = opts.transferFetch ?? opts.fetch;

  return {
    async presign(input) {
      const body = presignInputSchema.safeParse(input);
      if (!body.success) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR' };
      }
      return apiCall(
        opts.fetch,
        `${opts.baseUrl}/api/storage/presign`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: await opts.getCookie() },
          body: JSON.stringify(body.data),
        },
        presignedUrlSchema,
      );
    },

    async put(target, blob) {
      try {
        const res = await transfer(target.url, {
          method: 'PUT',
          headers: target.headers,
          body: blob,
        });
        return res.ok;
      } catch {
        return false;
      }
    },

    async get(url) {
      try {
        const res = await transfer(url);
        return {
          status: res.status,
          bytes: res.ok ? new Uint8Array(await res.arrayBuffer()) : null,
        };
      } catch {
        return { status: null, bytes: null };
      }
    },
  };
}

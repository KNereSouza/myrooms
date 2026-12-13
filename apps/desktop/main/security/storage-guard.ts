import type { StorageApi } from '@myrooms/client-core';
import type { PresignedUrl } from '@myrooms/shared-types';

/** Quantas URLs emitidas o main lembra (um envio usa uma; o resto é folga para downloads). */
const REMEMBERED = 200;

/**
 * O renderer pede, o main trafega: `PUT`/`GET` só em URLs que o **próprio main** recebeu do
 * `presign` (e com os cabeçalhos que o servidor assinou). Sem isso, um renderer comprometido usaria
 * o main como proxy para qualquer endereço, inclusive da rede interna.
 */
export function guardStorage(api: StorageApi, remembered: number = REMEMBERED): StorageApi {
  const issued = new Map<string, PresignedUrl>();

  return {
    async presign(input) {
      const result = await api.presign(input);
      if (result.ok && result.data) {
        issued.set(result.data.url, result.data);
        if (issued.size > remembered) {
          const oldest = issued.keys().next().value;
          if (oldest !== undefined) {
            issued.delete(oldest);
          }
        }
      }
      return result;
    },

    put(target, blob) {
      const signed = issued.get(target.url);
      if (!signed || !(blob instanceof Uint8Array)) {
        return Promise.resolve(false);
      }
      return api.put(signed, blob);
    },

    get(url) {
      return issued.has(url) ? api.get(url) : Promise.resolve({ status: null, bytes: null });
    },
  };
}

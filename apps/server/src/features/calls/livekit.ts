import { RoomServiceClient } from 'livekit-server-sdk';
import type { CallsLiveKit } from './calls-service';

/** Endereço HTTP do LiveKit a partir do `ws(s)://` configurado (a API de administração é HTTP). */
export const livekitHttpUrl = (url: string): string => url.replace(/^ws/, 'http');

/**
 * Administração do LiveKit real. `createRoom` é idempotente (devolve a sala se ela já existe), então
 * pedidos ao mesmo tempo não criam duas.
 */
export function createLiveKitAdmin(config: {
  url: string;
  apiKey: string;
  apiSecret: string;
}): CallsLiveKit {
  const client = new RoomServiceClient(livekitHttpUrl(config.url), config.apiKey, config.apiSecret);
  return {
    async ensureRoom(name) {
      await client.createRoom({ name });
    },
    async endRoom(name) {
      try {
        await client.deleteRoom(name);
      } catch (err) {
        if ((err as { status?: number }).status !== 404) {
          throw err;
        }
      }
    },
  };
}

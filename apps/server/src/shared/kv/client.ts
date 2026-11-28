import type { PresenceStatus } from '@myrooms/shared-types';
import { Redis } from 'ioredis';

/** Cliente Valkey (protocolo RESP, compatível com ioredis). */
export function createKv(url: string) {
  return new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 3 });
}

export type Kv = ReturnType<typeof createKv>;

const PRESENCE_TTL_SECONDS = 60;
const presenceKey = (userId: string) => `presence:${userId}`;

/** Marca a presença do usuário no Valkey com TTL; `offline` apaga a chave. */
export async function setPresence(kv: Kv, userId: string, status: PresenceStatus): Promise<void> {
  if (status === 'offline') {
    await kv.del(presenceKey(userId));
    return;
  }
  await kv.set(presenceKey(userId), status, 'EX', PRESENCE_TTL_SECONDS);
}

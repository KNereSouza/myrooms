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

/** Presença de vários usuários de uma vez (uma ida ao Valkey). Sem chave = `offline`. */
export async function getPresences(
  kv: Kv,
  userIds: readonly string[],
): Promise<Map<string, PresenceStatus>> {
  const result = new Map<string, PresenceStatus>();
  if (userIds.length === 0) {
    return result;
  }
  const values = await kv.mget(userIds.map(presenceKey));
  userIds.forEach((id, i) => {
    const value = values[i];
    result.set(id, value === 'online' || value === 'away' ? value : 'offline');
  });
  return result;
}

/**
 * Renova o prazo **sem mudar o status** (quem está `away` continua `away`). Se a chave expirou com
 * o aparelho ainda conectado, volta como `online`.
 */
export async function renewPresence(kv: Kv, userId: string): Promise<void> {
  await kv.set(presenceKey(userId), 'online', 'EX', PRESENCE_TTL_SECONDS, 'NX');
  await kv.expire(presenceKey(userId), PRESENCE_TTL_SECONDS);
}

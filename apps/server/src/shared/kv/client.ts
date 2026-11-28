import type { PresenceStatus } from '@myrooms/shared-types';
import { Redis } from 'ioredis';

/** Cliente Valkey (protocolo RESP, compatível com ioredis). */
export function createKv(url: string) {
  return new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 3 });
}

export type Kv = ReturnType<typeof createKv>;

const PRESENCE_TTL_SECONDS = 60;
const presenceKey = (userId: string) => `presence:${userId}`;

export async function setPresence(kv: Kv, userId: string, status: PresenceStatus): Promise<void> {
  if (status === 'offline') {
    await kv.del(presenceKey(userId));
    return;
  }
  await kv.set(presenceKey(userId), status, 'EX', PRESENCE_TTL_SECONDS);
}

export async function getPresence(kv: Kv, userId: string): Promise<PresenceStatus> {
  const value = await kv.get(presenceKey(userId));
  return value === 'online' || value === 'away' ? value : 'offline';
}

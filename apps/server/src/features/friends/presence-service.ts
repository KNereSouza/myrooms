import type { PresenceStatus } from '@myrooms/shared-types';
import { getPresences, type Kv, renewPresence, setPresence } from '../../shared/kv/index';
import type { PresenceHooks } from '../../shared/ws/index';
import type { Notify } from './friends-service';
import type { FriendsStore } from './friends-store';

/**
 * Presença (spec `amigos-presenca.md`). A presença é do **usuário**: `online` enquanto tiver uma
 * conexão. Só amigos aceitos recebem; ao conectar, o próprio usuário recebe o retrato de quem já
 * está online ou ausente. O estado fica no Valkey; o `offline` é a ausência da chave.
 */
export function createPresenceService(deps: {
  kv: Kv;
  store: Pick<FriendsStore, 'acceptedFriendIds'>;
  notify: Notify;
}): PresenceHooks {
  const { kv, store, notify } = deps;

  const broadcast = async (userId: string, status: PresenceStatus) => {
    for (const friendId of await store.acceptedFriendIds(userId)) {
      notify(friendId, { type: 'presence.update', userId, status });
    }
  };

  return {
    async connected(userId, { first, send }) {
      if (first) {
        await setPresence(kv, userId, 'online');
        await broadcast(userId, 'online');
      } else {
        await renewPresence(kv, userId);
      }
      const friendIds = await store.acceptedFriendIds(userId);
      for (const [id, status] of await getPresences(kv, friendIds)) {
        if (status !== 'offline') {
          send({ type: 'presence.update', userId: id, status });
        }
      }
    },

    heartbeat: (userId) => renewPresence(kv, userId),

    async set(userId, status) {
      const previous = (await getPresences(kv, [userId])).get(userId);
      if (previous === status) {
        return;
      }
      await setPresence(kv, userId, status);
      await broadcast(userId, status);
    },

    async disconnected(userId, { last }) {
      if (last) {
        await setPresence(kv, userId, 'offline');
        await broadcast(userId, 'offline');
      }
    },
  };
}

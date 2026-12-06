import type { FriendshipView, FriendsList, FriendView } from './friends';
import type { PresenceStatus } from './users';
import type { ServerWsEvent } from './ws-events';

/**
 * Estado de amigos e presença nos clientes (desktop e mobile compartilham). Funções puras: o app só
 * liga a rede (REST + WebSocket) e a tela. Spec `amigos-presenca.md`.
 *
 * `presence` fica separada da lista porque `presence.update` pode chegar antes de a lista trazer o
 * amigo (por exemplo logo depois de um aceite); a tela mistura as duas em `friendsView`.
 */
export interface FriendsState {
  list: FriendsList;
  presence: Record<string, PresenceStatus>;
}

export const initialFriendsState: FriendsState = {
  list: { friends: [], incoming: [], outgoing: [], blocked: [] },
  presence: {},
};

/** Estado a partir de um `GET /api/friends`; a presença do servidor substitui a que havia. */
export function loadFriends(list: FriendsList): FriendsState {
  return {
    list,
    presence: Object.fromEntries(list.friends.map((f) => [f.user.id, f.presence])),
  };
}

const without = <T extends { id: string }>(rows: T[], id: string): T[] =>
  rows.filter((row) => row.id !== id);

function removeFriendship(state: FriendsState, id: string): FriendsState {
  const { friends, incoming, outgoing, blocked } = state.list;
  const gone = friends.find((f) => f.id === id);
  if (![...friends, ...incoming, ...outgoing, ...blocked].some((row) => row.id === id)) {
    return state;
  }
  const presence = { ...state.presence };
  if (gone) {
    delete presence[gone.user.id];
  }
  return {
    list: {
      friends: without(friends, id),
      incoming: without<FriendshipView>(incoming, id),
      outgoing: without<FriendshipView>(outgoing, id),
      blocked: without<FriendshipView>(blocked, id),
    },
    presence,
  };
}

/**
 * Aplica um evento do WebSocket. `refetch: true` quando o evento não traz o bastante para montar a
 * linha (`friendship.update` só tem ids): o app recarrega `GET /api/friends`.
 */
export function applyServerEvent(
  state: FriendsState,
  event: ServerWsEvent,
): { state: FriendsState; refetch: boolean } {
  switch (event.type) {
    case 'presence.update':
      return {
        state: { ...state, presence: { ...state.presence, [event.userId]: event.status } },
        refetch: false,
      };
    case 'friendship.update':
      return { state, refetch: true };
    case 'friendship.removed':
      return { state: removeFriendship(state, event.friendshipId), refetch: false };
    default:
      return { state, refetch: false };
  }
}

const RANK: Record<PresenceStatus, number> = { online: 0, away: 1, offline: 2 };

/** Amigos com a presença atual, online primeiro, depois ausentes, depois offline; por nome em cada grupo. */
export function friendsView(state: FriendsState): FriendView[] {
  return state.list.friends
    .map((f) => ({ ...f, presence: state.presence[f.user.id] ?? f.presence }))
    .sort(
      (a, b) =>
        RANK[a.presence] - RANK[b.presence] || a.user.name.localeCompare(b.user.name, 'pt-BR'),
    );
}

import { describe, expect, it } from 'vitest';
import type { FriendsList, FriendView } from '../src/friends';
import {
  applyServerEvent,
  friendsView,
  initialFriendsState,
  loadFriends,
} from '../src/friends-state';

const view = (
  id: string,
  name: string,
  presence: FriendView['presence'] = 'offline',
): FriendView => ({
  id: `00000000-0000-4000-8000-00000000000${id}`,
  user: { id: `u${id}`, name, image: null, publicKey: null },
  createdAt: '2026-12-06T10:00:00Z',
  presence,
});
const pending = (id: string, name: string) => {
  const { presence: _presence, ...rest } = view(id, name);
  return rest;
};

const list: FriendsList = {
  friends: [view('1', 'Bia', 'online'), view('2', 'Caio')],
  incoming: [pending('3', 'Dani')],
  outgoing: [pending('4', 'Edu')],
  blocked: [pending('5', 'Fabi')],
};

describe('loadFriends', () => {
  it('guarda as listas e a presença que o servidor mandou', () => {
    const state = loadFriends(list);

    expect(state.list).toEqual(list);
    expect(state.presence).toEqual({ u1: 'online', u2: 'offline' });
  });

  it('o estado inicial é vazio', () => {
    expect(initialFriendsState.list).toEqual({
      friends: [],
      incoming: [],
      outgoing: [],
      blocked: [],
    });
  });
});

describe('applyServerEvent', () => {
  it('presence.update muda só a presença daquele usuário', () => {
    const { state, refetch } = applyServerEvent(loadFriends(list), {
      type: 'presence.update',
      userId: 'u2',
      status: 'away',
    });

    expect(refetch).toBe(false);
    expect(friendsView(state).find((f) => f.user.id === 'u2')?.presence).toBe('away');
    expect(friendsView(state).find((f) => f.user.id === 'u1')?.presence).toBe('online');
  });

  it('presence.update de quem ainda não está na lista fica guardado para quando chegar', () => {
    const { state } = applyServerEvent(initialFriendsState, {
      type: 'presence.update',
      userId: 'u9',
      status: 'online',
    });

    const loaded = { ...state, list: list };
    expect(state.presence).toEqual({ u9: 'online' });
    expect(friendsView(loaded).map((f) => f.user.id)).toEqual(['u1', 'u2']);
  });

  it('friendship.update pede para recarregar a lista (o evento não traz o nome nem a chave)', () => {
    const { state, refetch } = applyServerEvent(loadFriends(list), {
      type: 'friendship.update',
      friendship: {
        id: '00000000-0000-4000-8000-000000000009',
        requesterId: 'u9',
        addresseeId: 'me',
        status: 'pending',
        createdAt: '2026-12-06T10:00:00Z',
      },
    });

    expect(refetch).toBe(true);
    expect(state.list).toEqual(list);
  });

  it.each(['1', '3', '4', '5'])('friendship.removed tira a linha %s de onde estiver', (id) => {
    const { state, refetch } = applyServerEvent(loadFriends(list), {
      type: 'friendship.removed',
      friendshipId: `00000000-0000-4000-8000-00000000000${id}`,
    });

    expect(refetch).toBe(false);
    const all = [
      ...state.list.friends,
      ...state.list.incoming,
      ...state.list.outgoing,
      ...state.list.blocked,
    ];
    expect(all.map((r) => r.id)).not.toContain(`00000000-0000-4000-8000-00000000000${id}`);
    expect(all).toHaveLength(4);
  });

  it('friendship.removed de amigo também esquece a presença dele', () => {
    const { state } = applyServerEvent(loadFriends(list), {
      type: 'friendship.removed',
      friendshipId: '00000000-0000-4000-8000-000000000001',
    });

    expect(state.presence).toEqual({ u2: 'offline' });
  });

  it('friendship.removed de id desconhecido não muda nada', () => {
    const before = loadFriends(list);

    const { state, refetch } = applyServerEvent(before, {
      type: 'friendship.removed',
      friendshipId: '00000000-0000-4000-8000-0000000000ff',
    });

    expect(state).toEqual(before);
    expect(refetch).toBe(false);
  });

  it.each([{ type: 'pong' }, { type: 'error', code: 'X', message: 'x' }] as const)(
    'ignora eventos que não são de amizade ou presença (%j)',
    (event) => {
      const before = loadFriends(list);

      const { state, refetch } = applyServerEvent(before, event);

      expect(state).toBe(before);
      expect(refetch).toBe(false);
    },
  );
});

describe('friendsView', () => {
  it('ordena online, depois ausente, depois offline, e por nome dentro de cada grupo', () => {
    const state = loadFriends({
      friends: [
        view('1', 'Zeca', 'offline'),
        view('2', 'Ana', 'offline'),
        view('3', 'Caio', 'away'),
        view('4', 'Bia', 'online'),
        view('5', 'Ágata', 'online'),
      ],
      incoming: [],
      outgoing: [],
      blocked: [],
    });

    expect(friendsView(state).map((f) => f.user.name)).toEqual([
      'Ágata',
      'Bia',
      'Caio',
      'Ana',
      'Zeca',
    ]);
  });
});

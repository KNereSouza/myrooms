import type { Friendship, FriendsList, FriendView } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createFriendsStore, type FriendsApi } from '../../src/friends/friends-store';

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
const list = (friends: FriendView[] = []): FriendsList => ({
  friends,
  incoming: [],
  outgoing: [],
  blocked: [],
});
const friendship: Friendship = {
  id: '00000000-0000-4000-8000-000000000001',
  requesterId: 'me',
  addresseeId: 'u1',
  status: 'pending',
  createdAt: '2026-12-06T10:00:00Z',
};

interface Fail {
  ok: false;
  status: number | null;
  code?: string;
}
function fakeApi(initial: FriendsList = list()) {
  const api = {
    list: vi.fn(() => Promise.resolve({ ok: true as const, data: initial as FriendsList | null })),
    request: vi.fn((): Promise<unknown> => Promise.resolve({ ok: true, data: friendship })),
    respond: vi.fn((): Promise<unknown> => Promise.resolve({ ok: true, data: friendship })),
    remove: vi.fn((): Promise<unknown> => Promise.resolve({ ok: true, data: null })),
  };
  return api as typeof api & FriendsApi;
}
const fail = (status: number | null, code?: string): Fail =>
  code ? { ok: false, status, code } : { ok: false, status };

describe('load', () => {
  it('carrega a lista e marca como carregada', async () => {
    const api = fakeApi(list([view('1', 'Bia', 'online')]));
    const store = createFriendsStore(api);

    await store.getState().load();

    expect(store.getState().loaded).toBe(true);
    expect(store.getState().error).toBeNull();
    expect(store.getState().friends.list.friends).toHaveLength(1);
    expect(store.getState().friends.presence).toEqual({ u1: 'online' });
  });

  it('falha: guarda a mensagem e segue não carregada', async () => {
    const api = fakeApi();
    api.list.mockResolvedValueOnce(fail(null) as never);
    const store = createFriendsStore(api);

    await store.getState().load();

    expect(store.getState().loaded).toBe(false);
    expect(store.getState().error).toMatch(/tente de novo/);
  });

  it('um load seguinte com sucesso limpa o erro', async () => {
    const api = fakeApi();
    api.list.mockResolvedValueOnce(fail(null) as never);
    const store = createFriendsStore(api);
    await store.getState().load();

    await store.getState().load();

    expect(store.getState().error).toBeNull();
    expect(store.getState().loaded).toBe(true);
  });

  it('chamadas simultâneas viram uma só ida ao servidor', async () => {
    const api = fakeApi();
    const store = createFriendsStore(api);

    await Promise.all([store.getState().load(), store.getState().load()]);

    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('resposta antiga que chega depois da nova não a sobrescreve', async () => {
    const api = fakeApi();
    let releaseSlow: (v: unknown) => void = () => undefined;
    api.list
      .mockImplementationOnce(() => new Promise((r) => (releaseSlow = r)) as never)
      .mockResolvedValueOnce({ ok: true, data: list([view('2', 'Nova')]) } as never);
    const store = createFriendsStore(api);

    const slow = store.getState().load();
    await store.getState().reload(); // pedido novo, enquanto o primeiro ainda não voltou
    releaseSlow({ ok: true, data: list([view('1', 'Velha')]) });
    await slow;

    expect(store.getState().friends.list.friends.map((f) => f.user.name)).toEqual(['Nova']);
  });
});

describe('ações', () => {
  it('request: sucesso devolve null e recarrega a lista', async () => {
    const api = fakeApi();
    const store = createFriendsStore(api);

    const result = await store.getState().request('bia@example.com');

    expect(result).toBeNull();
    expect(api.request).toHaveBeenCalledWith('bia@example.com');
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('request: falha devolve a mensagem do código e não recarrega', async () => {
    const api = fakeApi();
    api.request.mockResolvedValueOnce(fail(409, 'ALREADY_FRIENDS'));
    const store = createFriendsStore(api);

    const result = await store.getState().request('bia@example.com');

    expect(result).toMatch(/já são amigos/);
    expect(api.list).not.toHaveBeenCalled();
  });

  it.each(['accept', 'reject', 'block'] as const)(
    'respond %s: repassa e recarrega',
    async (action) => {
      const api = fakeApi();
      const store = createFriendsStore(api);

      const result = await store.getState().respond(friendship.id, action);

      expect(result).toBeNull();
      expect(api.respond).toHaveBeenCalledWith(friendship.id, action);
      expect(api.list).toHaveBeenCalledTimes(1);
    },
  );

  it('respond: falha devolve a mensagem', async () => {
    const api = fakeApi();
    api.respond.mockResolvedValueOnce(fail(409, 'NOT_PENDING'));
    const store = createFriendsStore(api);

    expect(await store.getState().respond(friendship.id, 'accept')).toMatch(/já foi respondido/);
  });

  it('remove: sucesso recarrega; falha devolve a mensagem', async () => {
    const api = fakeApi();
    const store = createFriendsStore(api);
    expect(await store.getState().remove(friendship.id)).toBeNull();
    expect(api.list).toHaveBeenCalledTimes(1);

    api.remove.mockResolvedValueOnce(fail(404, 'NOT_FOUND'));
    expect(await store.getState().remove(friendship.id)).toMatch(/não existe mais/);
  });
});

describe('eventos do tempo real', () => {
  it('presence.update muda a presença sem ir ao servidor', async () => {
    const api = fakeApi(list([view('1', 'Bia')]));
    const store = createFriendsStore(api);
    await store.getState().load();

    store.getState().handleEvent({ type: 'presence.update', userId: 'u1', status: 'online' });

    expect(store.getState().friends.presence.u1).toBe('online');
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('friendship.removed tira a linha sem ir ao servidor', async () => {
    const api = fakeApi(list([view('1', 'Bia')]));
    const store = createFriendsStore(api);
    await store.getState().load();

    store.getState().handleEvent({
      type: 'friendship.removed',
      friendshipId: '00000000-0000-4000-8000-000000000001',
    });

    expect(store.getState().friends.list.friends).toEqual([]);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('friendship.update recarrega a lista (o evento só traz ids)', async () => {
    const api = fakeApi();
    const store = createFriendsStore(api);
    await store.getState().load();

    store.getState().handleEvent({ type: 'friendship.update', friendship });
    await vi.waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });
});

describe('conexão', () => {
  it('ao conectar (ou reconectar) recarrega, para recuperar o que passou offline', async () => {
    const api = fakeApi();
    const store = createFriendsStore(api);

    store.getState().setConnected(true);
    await vi.waitFor(() => expect(api.list).toHaveBeenCalledTimes(1));
    store.getState().setConnected(false);
    store.getState().setConnected(true);
    await vi.waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    expect(store.getState().connected).toBe(true);
  });

  it('ao desconectar não vai ao servidor e marca desconectado', () => {
    const api = fakeApi();
    const store = createFriendsStore(api);

    store.getState().setConnected(false);

    expect(store.getState().connected).toBe(false);
    expect(api.list).not.toHaveBeenCalled();
  });
});

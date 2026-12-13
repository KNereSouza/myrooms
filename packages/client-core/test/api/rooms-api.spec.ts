import { describe, expect, it, vi } from 'vitest';
import { createRoomsApi } from '../../src/api/rooms-api';

const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const ENV = 'A'.repeat(168);
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const detail = {
  id: ROOM,
  name: null,
  type: 'dm',
  ownerId: 'me',
  keyVersion: 1,
  createdAt: '2026-12-06T10:00:00Z',
  members: [{ id: 'me', name: 'Ana', image: null, publicKey: 'BBBB' }],
  keys: [{ keyVersion: 1, encryptedRoomKey: ENV }],
};

function setup(response: () => Promise<Response> = () => json(200, detail)) {
  const fetchFn = vi.fn((_url: string | URL | Request, _init?: RequestInit) => response());
  const api = createRoomsApi({
    fetch: fetchFn as unknown as typeof fetch,
    baseUrl: 'http://api.test',
    getCookie: () => Promise.resolve('session=abc'),
  });
  const last = () => {
    const [url, init] = fetchFn.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init as RequestInit & { headers: Record<string, string> } };
  };
  return { api, fetchFn, last };
}

describe('createRoomsApi', () => {
  it('list: GET /api/rooms com o cookie', async () => {
    const { api, last } = setup(() => json(200, []));

    expect(await api.list()).toEqual({ ok: true, data: [] });
    expect(last().url).toBe('http://api.test/api/rooms');
    expect(last().init.headers.cookie).toBe('session=abc');
  });

  it('open: GET /api/rooms/:id; id inválido nem sai do aparelho', async () => {
    const { api, last, fetchFn } = setup();

    expect(await api.open(ROOM)).toMatchObject({ ok: true, data: { id: ROOM } });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}`);
    fetchFn.mockClear();
    expect(await api.open('x')).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('create: POST /api/rooms com o corpo validado; 200 (DM existente) também vale', async () => {
    const { api, last } = setup(() => json(200, detail));

    const result = await api.create({
      type: 'dm',
      members: [
        { userId: 'me', encryptedRoomKey: ENV },
        { userId: 'u2', encryptedRoomKey: ENV },
      ],
    });

    expect(result).toMatchObject({ ok: true, data: { id: ROOM } });
    expect(last().init.method).toBe('POST');
    expect(JSON.parse(String(last().init.body)).type).toBe('dm');
  });

  it('create: corpo inválido nem sai do aparelho', async () => {
    const { api, fetchFn } = setup();

    const result = await api.create({ type: 'group', members: [] } as never);

    expect(result).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('changeMembers: PUT /api/rooms/:id/members → 204', async () => {
    const { api, last } = setup(() => Promise.resolve(new Response(null, { status: 204 })));

    const result = await api.changeMembers(ROOM, {
      keyVersion: 2,
      members: [
        { userId: 'me', encryptedRoomKey: ENV },
        { userId: 'u2', encryptedRoomKey: ENV },
      ],
    });

    expect(result).toEqual({ ok: true, data: null });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}/members`);
    expect(last().init.method).toBe('PUT');
  });

  it('changeMembers: o código do erro da API chega (KEY_VERSION_CONFLICT)', async () => {
    const { api } = setup(() =>
      json(409, { error: { code: 'KEY_VERSION_CONFLICT', message: 'x' } }),
    );

    const result = await api.changeMembers(ROOM, {
      keyVersion: 2,
      members: [
        { userId: 'me', encryptedRoomKey: ENV },
        { userId: 'u2', encryptedRoomKey: ENV },
      ],
    });

    expect(result).toEqual({ ok: false, status: 409, code: 'KEY_VERSION_CONFLICT' });
  });

  it('remove: DELETE /api/rooms/:id → 204', async () => {
    const { api, last } = setup(() => Promise.resolve(new Response(null, { status: 204 })));

    expect(await api.remove(ROOM)).toEqual({ ok: true, data: null });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}`);
    expect(last().init.method).toBe('DELETE');
  });

  it('remove: o código do erro da API chega (NOT_OWNER)', async () => {
    const { api } = setup(() => json(403, { error: { code: 'NOT_OWNER', message: 'x' } }));

    expect(await api.remove(ROOM)).toMatchObject({ ok: false, status: 403, code: 'NOT_OWNER' });
  });

  it('markRead: PUT /api/rooms/:id/read', async () => {
    const { api, last } = setup(() => Promise.resolve(new Response(null, { status: 204 })));

    expect(await api.markRead(ROOM)).toEqual({ ok: true, data: null });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}/read`);
    expect(last().init.method).toBe('PUT');
  });

  it('history: GET com before e limit na query', async () => {
    const { api, last } = setup(() => json(200, { messages: [], nextBefore: null }));
    const before = '3b241101-e2bb-4255-8caf-4136c566a962';

    expect(await api.history(ROOM, { before, limit: 30 })).toEqual({
      ok: true,
      data: { messages: [], nextBefore: null },
    });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}/messages?before=${before}&limit=30`);
    await api.history(ROOM, {});
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}/messages`);
  });

  it('history: só limit, só before ou id inválido', async () => {
    const { api, last, fetchFn } = setup(() => json(200, { messages: [], nextBefore: null }));
    const before = '3b241101-e2bb-4255-8caf-4136c566a962';

    await api.history(ROOM, { limit: 10 });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}/messages?limit=10`);
    await api.history(ROOM, { before });
    expect(last().url).toBe(`http://api.test/api/rooms/${ROOM}/messages?before=${before}`);
    fetchFn.mockClear();
    expect(await api.history('nao-e-uuid', {})).toMatchObject({ ok: false });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('entrada inválida nunca sai do aparelho (create, changeMembers, markRead)', async () => {
    const { api, fetchFn } = setup();
    const members = [{ userId: 'me', encryptedRoomKey: ENV }];

    expect(await api.create({ type: 'dm', members: [] })).toMatchObject({ ok: false });
    expect(await api.markRead('nao-e-uuid')).toMatchObject({ ok: false });
    expect(await api.remove('nao-e-uuid')).toMatchObject({ ok: false });
    expect(await api.changeMembers('nao-e-uuid', { keyVersion: 2, members })).toMatchObject({
      ok: false,
    });
    expect(await api.changeMembers(ROOM, { keyVersion: 0, members })).toMatchObject({ ok: false });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { createFriendsApi } from '../../src/api/friends-api';

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const friendship = {
  id: ID,
  requesterId: 'a',
  addresseeId: 'b',
  status: 'pending',
  createdAt: '2026-12-06T10:00:00Z',
};
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function setup(response: () => Promise<Response> = () => json(200, friendship)) {
  const fetchFn = vi.fn((_url: string | URL | Request, _init?: RequestInit) => response());
  const api = createFriendsApi({
    fetch: fetchFn as unknown as typeof fetch,
    baseUrl: 'http://api.test',
    getCookie: () => Promise.resolve('session=abc'),
  });
  const lastCall = () => {
    const [url, init] = fetchFn.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init as RequestInit & { headers: Record<string, string> } };
  };
  return { api, fetchFn, lastCall };
}

describe('createFriendsApi', () => {
  it('list: GET /api/friends com o cookie, e valida o corpo', async () => {
    const empty = { friends: [], incoming: [], outgoing: [], blocked: [] };
    const { api, lastCall } = setup(() => json(200, empty));

    const result = await api.list();

    expect(result).toEqual({ ok: true, data: empty });
    expect(lastCall().url).toBe('http://api.test/api/friends');
    expect(lastCall().init.method).toBe('GET');
    expect(lastCall().init.headers.cookie).toBe('session=abc');
  });

  it('request: POST /api/friends/requests com o e-mail normalizado', async () => {
    const { api, lastCall } = setup();

    const result = await api.request('  Bia@Example.COM ');

    expect(result).toMatchObject({ ok: true, data: { id: ID } });
    expect(lastCall().url).toBe('http://api.test/api/friends/requests');
    expect(lastCall().init.method).toBe('POST');
    expect(lastCall().init.headers['content-type']).toBe('application/json');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ addresseeEmail: 'bia@example.com' });
  });

  it('request: e-mail inválido nem sai do aparelho (400 VALIDATION_ERROR)', async () => {
    const { api, fetchFn } = setup();

    const result = await api.request('isto-nao-e-email');

    expect(result).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each(['accept', 'reject', 'block'] as const)(
    'respond %s: PATCH /api/friends/:id',
    async (action) => {
      const { api, lastCall } = setup();

      await api.respond(ID, action);

      expect(lastCall().url).toBe(`http://api.test/api/friends/${ID}`);
      expect(lastCall().init.method).toBe('PATCH');
      expect(JSON.parse(String(lastCall().init.body))).toEqual({ action });
    },
  );

  it('respond: 204 (reject) vira ok com null', async () => {
    const { api } = setup(() => Promise.resolve(new Response(null, { status: 204 })));

    expect(await api.respond(ID, 'reject')).toEqual({ ok: true, data: null });
  });

  it('remove: DELETE /api/friends/:id sem corpo', async () => {
    const { api, lastCall } = setup(() => Promise.resolve(new Response(null, { status: 204 })));

    const result = await api.remove(ID);

    expect(result).toEqual({ ok: true, data: null });
    expect(lastCall().init.method).toBe('DELETE');
    expect(lastCall().init.body).toBeUndefined();
    expect(lastCall().init.headers['content-type']).toBeUndefined();
  });

  it.each([
    ['respond', (api: ReturnType<typeof setup>['api']) => api.respond('nao-e-uuid', 'accept')],
    ['remove', (api: ReturnType<typeof setup>['api']) => api.remove('nao-e-uuid')],
  ])('%s: id que não é UUID nem sai do aparelho', async (_name, call) => {
    const { api, fetchFn } = setup();

    expect(await call(api)).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('erro da API chega com status e code', async () => {
    const { api } = setup(() => json(409, { error: { code: 'ALREADY_FRIENDS', message: 'x' } }));

    expect(await api.request('bia@example.com')).toEqual({
      ok: false,
      status: 409,
      code: 'ALREADY_FRIENDS',
    });
  });

  it('o cookie é lido a cada chamada (a sessão pode renovar)', async () => {
    const cookies = ['session=1', 'session=2'];
    const fetchFn = vi.fn((_url: string | URL | Request, _init?: RequestInit) =>
      json(200, { friends: [], incoming: [], outgoing: [], blocked: [] }),
    );
    const api = createFriendsApi({
      fetch: fetchFn as unknown as typeof fetch,
      baseUrl: 'http://api.test',
      getCookie: () => cookies.shift() ?? '',
    });

    await api.list();
    await api.list();

    const sent = fetchFn.mock.calls.map(
      ([, init]) => ({ ...(init?.headers as Record<string, string>) }).cookie,
    );
    expect(sent).toEqual(['session=1', 'session=2']);
  });
});

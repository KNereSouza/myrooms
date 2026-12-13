import { describe, expect, it, vi } from 'vitest';
import { createCallsApi } from '../../src/api/calls-api';

const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const token = { url: 'wss://live.test', token: 'jwt', expiresAt: '2026-12-12T10:02:00Z' };

function setup(respond: () => Promise<Response> = () => json(200, token)) {
  const fetchFn = vi.fn((_u: string | URL | Request, _i?: RequestInit) => respond());
  const api = createCallsApi({
    fetch: fetchFn as unknown as typeof fetch,
    baseUrl: 'http://api.test',
    getCookie: () => Promise.resolve('session=abc'),
  });
  return { api, fetchFn };
}

describe('createCallsApi', () => {
  it('token: POST /api/calls/token com o cookie e o corpo validado', async () => {
    const { api, fetchFn } = setup();

    const result = await api.token(ROOM, 3);

    expect(result).toEqual({ ok: true, data: token });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(String(url)).toBe('http://api.test/api/calls/token');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      cookie: 'session=abc',
      'content-type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({ roomId: ROOM, keyVersion: 3 });
  });

  it('token com entrada inválida: 400 no aparelho, sem rede', async () => {
    const { api, fetchFn } = setup();

    const result = await api.token('nao-uuid', 0);

    expect(result).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('token: erro da API vira { ok:false } com status e código', async () => {
    const { api } = setup(() =>
      json(409, {
        error: { code: 'STALE_KEY_VERSION', message: 'x', details: { currentKeyVersion: 4 } },
      }),
    );

    expect(await api.token(ROOM, 3)).toEqual({ ok: false, status: 409, code: 'STALE_KEY_VERSION' });
  });

  it('token: resposta fora do contrato vira falha sem status', async () => {
    const { api } = setup(() => json(200, { url: 'http://x', token: '' }));

    expect(await api.token(ROOM, 1)).toEqual({ ok: false, status: null });
  });

  it('active: GET /api/calls/active com o cookie', async () => {
    const calls = { calls: [{ roomId: ROOM, participants: ['u1'] }] };
    const { api, fetchFn } = setup(() => json(200, calls));

    const result = await api.active();

    expect(result).toEqual({ ok: true, data: calls });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(String(url)).toBe('http://api.test/api/calls/active');
    expect(init?.method).toBe('GET');
    expect(init?.headers).toMatchObject({ cookie: 'session=abc' });
  });
});

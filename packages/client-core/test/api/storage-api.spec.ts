import { describe, expect, it, vi } from 'vitest';
import { createStorageApi } from '../../src/api/storage-api';

const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const KEY = `rooms/${ROOM}/3b241101-e2bb-4255-8caf-4136c566a962`;
const signed = {
  url: 'http://bucket.test/obj?sig=1',
  key: KEY,
  expiresAt: '2026-12-12T10:05:00Z',
  headers: { 'content-type': 'application/octet-stream' },
};
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function setup(
  api: () => Promise<Response> = () => json(200, signed),
  bucket: () => Promise<Response> = () => Promise.resolve(new Response(null, { status: 200 })),
) {
  const apiFetch = vi.fn((_u: string | URL | Request, _i?: RequestInit) => api());
  const bucketFetch = vi.fn((_u: string | URL | Request, _i?: RequestInit) => bucket());
  const storage = createStorageApi({
    fetch: apiFetch as unknown as typeof fetch,
    transferFetch: bucketFetch as unknown as typeof fetch,
    baseUrl: 'http://api.test',
    getCookie: () => Promise.resolve('session=abc'),
  });
  return { storage, apiFetch, bucketFetch };
}

describe('createStorageApi', () => {
  it('presign put: POST /api/storage/presign com o cookie e o corpo validado', async () => {
    const { storage, apiFetch } = setup();

    const result = await storage.presign({ op: 'put', roomId: ROOM, size: 100 });

    expect(result).toEqual({ ok: true, data: signed });
    const [url, init] = apiFetch.mock.calls[0] ?? [];
    expect(String(url)).toBe('http://api.test/api/storage/presign');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      cookie: 'session=abc',
      'content-type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({ op: 'put', roomId: ROOM, size: 100 });
  });

  it('entrada inválida é recusada no aparelho (400), sem rede', async () => {
    const { storage, apiFetch } = setup();

    const bad = await storage.presign({ op: 'put', roomId: 'nao-uuid', size: 100 });
    const tooBig = await storage.presign({ op: 'put', roomId: ROOM, size: 200 * 1024 * 1024 });

    expect(bad).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(tooBig.ok).toBe(false);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('erro da API vira { ok:false } com status e código', async () => {
    const { storage } = setup(() => json(403, { error: { code: 'NOT_FRIENDS', message: 'x' } }));

    expect(await storage.presign({ op: 'get', roomId: ROOM, key: KEY })).toEqual({
      ok: false,
      status: 403,
      code: 'NOT_FRIENDS',
    });
  });

  it('put: PUT no bucket com os cabeçalhos assinados, SEM o cookie da sessão', async () => {
    const { storage, bucketFetch } = setup();
    const blob = new Uint8Array([1, 2, 3]);

    expect(await storage.put(signed, blob)).toBe(true);

    const [url, init] = bucketFetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(signed.url);
    expect(init?.method).toBe('PUT');
    expect(init?.headers).toEqual({ 'content-type': 'application/octet-stream' });
    expect(init?.body).toBe(blob);
  });

  it('put: o bucket recusa (403) ou a rede cai: false', async () => {
    expect(
      await setup(undefined, () =>
        Promise.resolve(new Response(null, { status: 403 })),
      ).storage.put(signed, new Uint8Array(1)),
    ).toBe(false);
    expect(
      await setup(undefined, () => Promise.reject(new Error('rede'))).storage.put(
        signed,
        new Uint8Array(1),
      ),
    ).toBe(false);
  });

  it('get: devolve o status e os bytes; sem cookie', async () => {
    const { storage, bucketFetch } = setup(undefined, () =>
      Promise.resolve(new Response(new Uint8Array([9, 8, 7]), { status: 200 })),
    );

    const result = await storage.get(signed.url);

    expect(result).toEqual({ status: 200, bytes: new Uint8Array([9, 8, 7]) });
    expect(bucketFetch.mock.calls[0]?.[1]).toBeUndefined();
  });

  it('get: 403 do bucket volta o status sem bytes; rede caída volta status nulo', async () => {
    const denied = setup(undefined, () => Promise.resolve(new Response('x', { status: 403 })));
    const down = setup(undefined, () => Promise.reject(new Error('rede')));

    expect(await denied.storage.get(signed.url)).toEqual({ status: 403, bytes: null });
    expect(await down.storage.get(signed.url)).toEqual({ status: null, bytes: null });
  });

  it('sem transferFetch, usa o mesmo fetch para o bucket', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    const storage = createStorageApi({
      fetch: fetchFn as unknown as typeof fetch,
      baseUrl: 'http://api.test',
      getCookie: () => 'c',
    });

    expect(await storage.put(signed, new Uint8Array(1))).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

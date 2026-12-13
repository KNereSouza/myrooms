import { describe, expect, it, vi } from 'vitest';
import { createAccountApi } from '../../src/api/account-api';

const session = {
  id: 's1',
  current: true,
  ipAddress: '203.0.113.7',
  userAgent: 'ua',
  createdAt: '2026-12-06T10:00:00.000Z',
  lastSeenAt: '2026-12-06T11:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
};
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const empty = (status = 204) => Promise.resolve(new Response(null, { status }));

function setup(response: () => Promise<Response>) {
  const fetchFn = vi.fn((_url: string | URL | Request, _init?: RequestInit) => response());
  const api = createAccountApi({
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

describe('createAccountApi', () => {
  it('listSessions: GET com o cookie e valida o corpo', async () => {
    const { api, lastCall } = setup(() => json(200, [session]));

    const result = await api.listSessions();

    expect(result).toEqual({ ok: true, data: [session] });
    expect(lastCall().url).toBe('http://api.test/api/account/sessions');
    expect(lastCall().init.method).toBe('GET');
    expect(lastCall().init.headers.cookie).toBe('session=abc');
  });

  it('listSessions: corpo fora do contrato vira falha sem status', async () => {
    const { api } = setup(() => json(200, [{ id: 's1' }]));

    expect(await api.listSessions()).toEqual({ ok: false, status: null });
  });

  it('revokeSession: DELETE do id, escapado na URL', async () => {
    const { api, lastCall } = setup(() => empty());

    const result = await api.revokeSession('a/b c');

    expect(result).toEqual({ ok: true, data: null });
    expect(lastCall().url).toBe('http://api.test/api/account/sessions/a%2Fb%20c');
    expect(lastCall().init.method).toBe('DELETE');
  });

  it('revokeSession: id vazio é recusado no aparelho, sem rede', async () => {
    const { api, fetchFn } = setup(() => empty());

    expect(await api.revokeSession('')).toEqual({
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('revokeSession: devolve o código do erro (409 da própria sessão)', async () => {
    const { api } = setup(() =>
      json(409, { error: { code: 'CANNOT_REVOKE_CURRENT', message: 'x' } }),
    );

    expect(await api.revokeSession('s1')).toEqual({
      ok: false,
      status: 409,
      code: 'CANNOT_REVOKE_CURRENT',
    });
  });

  it('revokeOthers: DELETE em /sessions e devolve quantas', async () => {
    const { api, lastCall } = setup(() => json(200, { revoked: 2 }));

    const result = await api.revokeOthers();

    expect(result).toEqual({ ok: true, data: { revoked: 2 } });
    expect(lastCall().url).toBe('http://api.test/api/account/sessions');
    expect(lastCall().init.method).toBe('DELETE');
  });

  it('changeVault: PUT com o corpo em JSON', async () => {
    const { api, lastCall } = setup(() => empty());
    const body = {
      currentEncryptedPrivateKey: 'AAAA',
      encryptedPrivateKey: 'BBBB',
      keySalt: 'CCCC',
      keyParams: 'pbkdf2-sha256$600000',
    };

    const result = await api.changeVault(body);

    expect(result).toEqual({ ok: true, data: null });
    expect(lastCall().url).toBe('http://api.test/api/users/me/vault');
    expect(lastCall().init.method).toBe('PUT');
    expect(lastCall().init.headers['content-type']).toBe('application/json');
    expect(JSON.parse(String(lastCall().init.body))).toEqual(body);
  });

  it('changeVault: corpo inválido é recusado no aparelho, sem rede', async () => {
    const { api, fetchFn } = setup(() => empty());

    const result = await api.changeVault({ keyParams: 'md5' } as never);

    expect(result).toEqual({ ok: false, status: 400, code: 'VALIDATION_ERROR' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('sem rede: status nulo', async () => {
    const { api } = setup(() => Promise.reject(new Error('offline')));

    expect(await api.listSessions()).toEqual({ ok: false, status: null });
  });
});

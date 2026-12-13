import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiCall, toWebSocketUrl } from '../../src/api/api-call';

const json = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  );
const schema = z.object({ id: z.string() });
const call = (fetchFn: typeof fetch) =>
  apiCall(fetchFn, 'http://api.test/x', { method: 'GET' }, schema);

describe('apiCall', () => {
  it('2xx com corpo válido: ok com os dados no formato do schema', async () => {
    const result = await call(() => json(200, { id: 'a', extra: 'ignorado' }));

    expect(result).toEqual({ ok: true, data: { id: 'a' } });
  });

  it('204 sem corpo: ok com null (schema nulo)', async () => {
    const result = await apiCall(
      () => Promise.resolve(new Response(null, { status: 204 })),
      'http://api.test/x',
      { method: 'DELETE' },
      null,
    );

    expect(result).toEqual({ ok: true, data: null });
  });

  it('204 vale ok com null mesmo quando a rota às vezes devolve corpo (PATCH reject)', async () => {
    const result = await call(() => Promise.resolve(new Response(null, { status: 204 })));

    expect(result).toEqual({ ok: true, data: null });
  });

  it('erro da API: devolve o status e o code do corpo', async () => {
    const result = await call(() =>
      json(409, { error: { code: 'ALREADY_FRIENDS', message: 'x' } }),
    );

    expect(result).toEqual({ ok: false, status: 409, code: 'ALREADY_FRIENDS' });
  });

  it('erro sem corpo no formato da API: só o status', async () => {
    const result = await call(() => Promise.resolve(new Response('<html>', { status: 502 })));

    expect(result).toEqual({ ok: false, status: 502 });
  });

  it('rede fora do ar: status nulo', async () => {
    const result = await call(() => Promise.reject(new Error('ECONNREFUSED')));

    expect(result).toEqual({ ok: false, status: null });
  });

  it('corpo fora do contrato (servidor mais novo ou antigo): falha sem estourar', async () => {
    const result = await call(() => json(200, { nome: 'sem id' }));

    expect(result).toEqual({ ok: false, status: null });
  });
});

describe('toWebSocketUrl', () => {
  it.each([
    ['http://localhost:3000', 'ws://localhost:3000/ws'],
    ['https://api.myrooms.dev', 'wss://api.myrooms.dev/ws'],
    ['https://api.myrooms.dev/', 'wss://api.myrooms.dev/ws'],
  ])('%s → %s', (api, expected) => {
    expect(toWebSocketUrl(api)).toBe(expected);
  });
});

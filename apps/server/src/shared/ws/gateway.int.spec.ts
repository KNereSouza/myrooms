import { once } from 'node:events';
import { NATIVE_WS_ORIGIN } from '@myrooms/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startTestApp, type TestApp } from '../../testing/test-app';

/** Integração do `/ws`: handshake, presença no Valkey real e validação de eventos. */
let t: TestApp;
let base: string;
const ana = { id: 'user-ana', email: 'ana@example.com', role: 'user' } as const;

beforeAll(async () => {
  t = await startTestApp();
  base = await t.listen();
});
afterAll(() => t.close());

function connect(headers: Record<string, string> = {}) {
  return new WebSocket(`${base}/ws`, { headers });
}

/** Conecta e espera o handshake completar (para poder enviar). */
async function connectOpen(headers: Record<string, string> = {}) {
  const ws = connect(headers);
  await once(ws, 'open');
  return ws;
}

function nextMessage(ws: { once: (e: 'message', cb: (d: Buffer) => void) => void }) {
  return new Promise<unknown>((resolve) =>
    ws.once('message', (data) => resolve(JSON.parse(data.toString('utf8')))),
  );
}

function closeOf(ws: { once: (e: 'close', cb: (code: number, reason: Buffer) => void) => void }) {
  return new Promise<{ code: number; reason: string }>((resolve) =>
    ws.once('close', (code, reason) => resolve({ code, reason: reason.toString() })),
  );
}

describe('WS /ws', () => {
  it('fecha com 4401 sem sessão', async () => {
    const ws = connect();
    expect(await closeOf(ws)).toEqual({ code: 4401, reason: 'UNAUTHORIZED' });
  });

  it('fecha com 4403 para usuário banido', async () => {
    const ws = connect(t.as({ ...ana, banned: true }));
    expect(await closeOf(ws)).toEqual({ code: 4403, reason: 'BANNED' });
  });

  it('fecha com 4403 para Origin fora de CORS_ORIGINS', async () => {
    const ws = connect({ ...t.as(ana), origin: 'https://evil.example' });
    expect(await closeOf(ws)).toEqual({ code: 4403, reason: 'ORIGIN_NOT_ALLOWED' });
  });

  it('aceita a Origin declarada pelo app nativo', async () => {
    const ws = await connectOpen({ ...t.as(ana), origin: NATIVE_WS_ORIGIN });
    ws.send(JSON.stringify({ type: 'ping' }));
    expect(await nextMessage(ws)).toEqual({ type: 'pong' });
    ws.close();
  });

  it('marca online no Valkey, responde ping com pong e marca offline ao fechar', async () => {
    const ws = await connectOpen(t.as(ana));
    ws.send(JSON.stringify({ type: 'ping' }));
    expect(await nextMessage(ws)).toEqual({ type: 'pong' });
    expect(await t.kv.get(`presence:${ana.id}`)).toBe('online');

    ws.close();
    await closeOf(ws);
    await expect.poll(() => t.kv.get(`presence:${ana.id}`)).toBeNull();
  });

  it('rejeita JSON inválido e evento desconhecido sem derrubar a conexão', async () => {
    const ws = await connectOpen(t.as(ana));
    ws.send('isto não é json');
    expect(await nextMessage(ws)).toMatchObject({ type: 'error', code: 'INVALID_JSON' });

    ws.send(JSON.stringify({ type: 'hack' }));
    expect(await nextMessage(ws)).toMatchObject({ type: 'error', code: 'INVALID_EVENT' });
    ws.close();
  });
});

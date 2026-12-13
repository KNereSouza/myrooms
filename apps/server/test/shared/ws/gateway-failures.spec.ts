import { once } from 'node:events';
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ConnectionRegistry } from '../../../src/shared/ws/connection-registry';
import { wsGateway } from '../../../src/shared/ws/gateway';
import type { PresenceHooks } from '../../../src/shared/ws/presence-hooks';

/**
 * Se o Valkey (ou a regra de presença) falhar, a conexão do usuário **não** pode cair nem deixar
 * rejeição solta: o gateway registra o aviso e segue atendendo.
 */
const boom = () => Promise.reject(new Error('valkey fora do ar'));
const failing: PresenceHooks = {
  connected: () => Promise.resolve(),
  heartbeat: boom,
  set: boom,
  disconnected: boom,
};

const app = Fastify();
let url: string;
const registry = new ConnectionRegistry();

beforeAll(async () => {
  await app.register(wsGateway, {
    resolveSession: () =>
      Promise.resolve({ user: { id: 'u1', banned: false }, session: { id: 's1' } } as never),
    registry,
    presence: failing,
    chat: { send: () => Promise.resolve(null), typing: () => Promise.resolve() },
    allowedOrigins: [],
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  url = `ws://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/ws`;
});
afterAll(() => app.close());

const nextMessage = (ws: WebSocket) =>
  new Promise<unknown>((resolve) =>
    ws.once('message', (data) => resolve(JSON.parse(data.toString('utf8')))),
  );

describe('falha na presença', () => {
  it('ping ainda recebe pong e presence.set não derruba a conexão', async () => {
    const ws = new WebSocket(url);
    await once(ws, 'open');

    ws.send(JSON.stringify({ type: 'presence.set', status: 'away' }));
    ws.send(JSON.stringify({ type: 'ping' }));

    expect(await nextMessage(ws)).toEqual({ type: 'pong' });
    ws.close();
    await once(ws, 'close');
  });

  it('falhar ao encerrar não deixa a conexão no registro', async () => {
    const ws = new WebSocket(url);
    await once(ws, 'open');
    ws.send(JSON.stringify({ type: 'ping' }));
    await nextMessage(ws);
    expect(registry.isOnline('u1')).toBe(true);

    ws.close();
    await once(ws, 'close');

    await expect.poll(() => registry.isOnline('u1')).toBe(false);
  });
});

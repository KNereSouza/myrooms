import websocket from '@fastify/websocket';
import { clientWsEventSchema, type ServerWsEvent } from '@myrooms/shared-types';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance } from 'fastify';
import type { Auth } from '../../features/auth/index';
import { type Kv, setPresence } from '../kv/index';
import type { ConnectionRegistry } from './connection-registry';

export interface WsGatewayOptions {
  auth: Auth;
  kv: Kv;
  registry: ConnectionRegistry;
}

/**
 * Gateway WebSocket em /ws. Autentica pelo cookie de sessão do Better Auth no upgrade,
 * valida cada evento recebido com Zod e roteia para as features.
 */
export async function wsGateway(app: FastifyInstance, opts: WsGatewayOptions) {
  await app.register(websocket, { options: { maxPayload: 512 * 1024 } });

  app.get('/ws', { websocket: true }, async (socket, request) => {
    const session = await opts.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) {
      socket.close(4401, 'UNAUTHORIZED');
      return;
    }
    const userId = session.user.id;
    const send = (event: ServerWsEvent) => socket.send(JSON.stringify(event));

    opts.registry.add(userId, socket);
    await setPresence(opts.kv, userId, 'online');

    socket.on('message', (raw: Buffer) => {
      let json: unknown;
      try {
        json = JSON.parse(raw.toString('utf8'));
      } catch {
        send({ type: 'error', code: 'INVALID_JSON', message: 'Payload não é JSON' });
        return;
      }
      const parsed = clientWsEventSchema.safeParse(json);
      if (!parsed.success) {
        send({ type: 'error', code: 'INVALID_EVENT', message: parsed.error.message });
        return;
      }
      const event = parsed.data;
      switch (event.type) {
        case 'ping':
          void setPresence(opts.kv, userId, 'online');
          send({ type: 'pong' });
          return;
        default:
          // TODO(v0.1): rotear para features (rooms, messages, presence) via handlers registrados.
          send({ type: 'error', code: 'NOT_IMPLEMENTED', message: event.type });
      }
    });

    socket.on('close', () => {
      if (opts.registry.remove(userId, socket)) {
        void setPresence(opts.kv, userId, 'offline');
      }
    });
  });
}

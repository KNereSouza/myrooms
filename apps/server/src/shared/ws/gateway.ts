import websocket from '@fastify/websocket';
import { clientWsEventSchema, type ServerWsEvent } from '@myrooms/shared-types';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginAsync } from 'fastify';
import { type Kv, setPresence } from '../kv/index';
import type { SessionResolver } from '../middleware/index';
import type { ConnectionRegistry } from './connection-registry';

export interface WsGatewayOptions {
  resolveSession: SessionResolver;
  kv: Kv;
  registry: ConnectionRegistry;
  /** Origens web aceitas no handshake (mesma lista do CORS). */
  allowedOrigins: readonly string[];
}

/** Códigos de fechamento (faixa 4000–4999 é livre para a aplicação). */
export const WS_CLOSE = {
  unauthorized: 4401,
  forbidden: 4403,
} as const;

/**
 * Proteção contra Cross-Site WebSocket Hijacking: o handshake leva o cookie de sessão, então
 * uma página de outra origem poderia abrir o WS em nome do usuário. Navegadores sempre enviam
 * `Origin` e scripts não conseguem forjá-lo; clientes nativos (mobile) não enviam.
 */
export function isAllowedWsOrigin(origin: string | undefined, allowed: readonly string[]): boolean {
  if (origin === undefined) {
    return true;
  }
  return allowed.includes(origin);
}

/**
 * Gateway WebSocket em /ws. Valida a origem e a sessão (Better Auth) no upgrade, recusa
 * usuários banidos, valida cada evento com Zod e roteia para as features.
 */
export const wsGateway: FastifyPluginAsync<WsGatewayOptions> = async (app, opts) => {
  await app.register(websocket, { options: { maxPayload: 512 * 1024 } });

  app.get('/ws', { websocket: true }, async (socket, request) => {
    // O listener tem de existir já no handshake: os `await` abaixo deixariam frames cair no vazio.
    const pending: Buffer[] = [];
    let handler: ((raw: Buffer) => void) | null = null;
    socket.on('message', (raw: Buffer) => (handler ? handler(raw) : pending.push(raw)));

    if (!isAllowedWsOrigin(request.headers.origin, opts.allowedOrigins)) {
      request.log.warn({ origin: request.headers.origin }, 'ws: origem recusada');
      socket.close(WS_CLOSE.forbidden, 'ORIGIN_NOT_ALLOWED');
      return;
    }
    const session = await opts.resolveSession(fromNodeHeaders(request.headers));
    if (!session) {
      socket.close(WS_CLOSE.unauthorized, 'UNAUTHORIZED');
      return;
    }
    if (session.user.banned) {
      socket.close(WS_CLOSE.forbidden, 'BANNED');
      return;
    }
    const userId = session.user.id;
    const send = (event: ServerWsEvent) => socket.send(JSON.stringify(event));

    opts.registry.add(userId, socket);
    await setPresence(opts.kv, userId, 'online');

    const onMessage = (raw: Buffer) => {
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
          void setPresence(opts.kv, userId, 'online').catch((err: unknown) =>
            request.log.warn({ err }, 'ws: falha ao renovar presença'),
          );
          send({ type: 'pong' });
          return;
        default:
          // Features ainda não implementadas (rooms, messages, presence) — ver v0.1-core.md.
          send({ type: 'error', code: 'NOT_IMPLEMENTED', message: event.type });
      }
    };
    // Mensagens que chegaram durante a sessão/presença (o cliente pode enviar logo após o `open`).
    for (const raw of pending.splice(0)) {
      onMessage(raw);
    }
    handler = onMessage;

    socket.on('close', () => {
      if (opts.registry.remove(userId, socket)) {
        void setPresence(opts.kv, userId, 'offline').catch((err: unknown) =>
          request.log.warn({ err }, 'ws: falha ao marcar offline'),
        );
      }
    });
  });
};

import websocket from '@fastify/websocket';
import { clientWsEventSchema, NATIVE_WS_ORIGIN, type ServerWsEvent } from '@myrooms/shared-types';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginAsync } from 'fastify';
import type { SessionResolver } from '../middleware/index';
import type { ChatHooks } from './chat-hooks';
import type { ConnectionRegistry } from './connection-registry';
import type { PresenceHooks } from './presence-hooks';

export interface WsGatewayOptions {
  resolveSession: SessionResolver;
  presence: PresenceHooks;
  chat: ChatHooks;
  registry: ConnectionRegistry;
  /** Origens web aceitas no handshake (mesma lista do CORS). */
  allowedOrigins: readonly string[];
}

/** Códigos de fechamento (faixa 4000–4999 é livre para a aplicação). */
export const WS_CLOSE = {
  unauthorized: 4401,
  forbidden: 4403,
} as const;

/** Motivos de fechamento que o cliente reconhece (`reason`). */
export const WS_REASON = {
  sessionRevoked: 'SESSION_REVOKED',
  banned: 'BANNED',
} as const;

/**
 * Proteção contra Cross-Site WebSocket Hijacking: o handshake leva o cookie de sessão, então
 * uma página de outra origem poderia abrir o WS em nome do usuário. Navegadores sempre enviam
 * `Origin` e scripts não conseguem forjá-lo. O desktop (Node) não envia; o React Native envia
 * sempre uma (por padrão a URL do server), então o app declara `NATIVE_WS_ORIGIN`, que nenhuma
 * página consegue usar: o navegador só envia a origem da própria página.
 */
export function isAllowedWsOrigin(origin: string | undefined, allowed: readonly string[]): boolean {
  if (origin === undefined) {
    return true;
  }
  return origin === NATIVE_WS_ORIGIN || allowed.includes(origin);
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
      socket.close(WS_CLOSE.forbidden, WS_REASON.banned);
      return;
    }
    const userId = session.user.id;
    const send = (event: ServerWsEvent) => socket.send(JSON.stringify(event));

    const first = !opts.registry.isOnline(userId);
    opts.registry.add(userId, socket, session.session.id);
    // O `close` precisa estar ligado antes de qualquer `await`: fechar durante a entrada não pode
    // deixar a conexão no registro.
    socket.on('close', () => {
      const last = opts.registry.remove(userId, socket);
      void opts.presence
        .disconnected(userId, { last })
        .catch((err: unknown) => request.log.warn({ err }, 'ws: falha ao encerrar presença'));
    });
    await opts.presence.connected(userId, { first, send });

    const onMessage = async (raw: Buffer): Promise<void> => {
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
          await opts.presence
            .heartbeat(userId)
            .catch((err: unknown) => request.log.warn({ err }, 'ws: falha ao renovar presença'));
          send({ type: 'pong' });
          return;
        case 'presence.set':
          await opts.presence
            .set(userId, event.status)
            .catch((err: unknown) => request.log.warn({ err }, 'ws: falha ao mudar presença'));
          return;
        case 'message.send': {
          const { type: _type, ...input } = event;
          const failure = await opts.chat.send(userId, input).catch((err: unknown) => {
            request.log.error({ err }, 'ws: falha ao enviar mensagem');
            return {
              type: 'error',
              code: 'INTERNAL',
              message: 'não foi possível enviar a mensagem',
            } satisfies ServerWsEvent;
          });
          if (failure) {
            send(failure);
          }
          return;
        }
        case 'typing':
          await opts.chat
            .typing(userId, event.roomId)
            .catch((err: unknown) => request.log.warn({ err }, 'ws: falha ao avisar digitação'));
          return;
      }
    };
    // Uma mensagem por vez, na ordem em que chegaram: o `pong` só sai depois de tudo o que veio
    // antes dele (o cliente conta com isso para saber que a mudança já valeu).
    let queue: Promise<void> = Promise.resolve();
    const enqueue = (raw: Buffer) => {
      queue = queue
        .then(() => onMessage(raw))
        .catch((err: unknown) => request.log.error({ err }, 'ws: erro ao tratar mensagem'));
    };
    // Mensagens que chegaram durante a sessão/presença (o cliente pode enviar logo após o `open`).
    for (const raw of pending.splice(0)) {
      enqueue(raw);
    }
    handler = enqueue;
  });
};

import { once } from 'node:events';
import {
  type ClientWsEvent,
  type PresenceStatus,
  type ServerWsEvent,
  serverWsEventSchema,
} from '@myrooms/shared-types';
import WebSocket from 'ws';

/** Cliente WebSocket de teste: guarda os eventos recebidos e sabe esperar o servidor "assentar". */
export interface TestSocket {
  /** Tudo o que o servidor mandou, em ordem, exceto `pong`. */
  events: ServerWsEvent[];
  /** Só os `presence.update`, na forma `userId → status`. */
  presence(): Array<{ userId: string; status: PresenceStatus }>;
  /** Resolve quando o servidor fecha a conexão, com o código e o motivo. */
  closed: Promise<{ code: number; reason: string }>;
  send(event: ClientWsEvent | string): void;
  /**
   * Envia um `ping` e espera o `pong`: como o servidor responde em ordem, tudo o que ele já tinha
   * enviado antes chegou. Prova que **não** veio evento sem usar `sleep`.
   */
  settle(): Promise<void>;
  close(): Promise<void>;
}

/** Abre o `/ws` já registrado no servidor (espera o primeiro `pong`). */
export async function openSocket(
  base: string,
  headers: Record<string, string>,
): Promise<TestSocket> {
  const ws = new WebSocket(`${base}/ws`, { headers });
  const events: ServerWsEvent[] = [];
  ws.on('message', (raw: Buffer) => {
    const event = serverWsEventSchema.parse(JSON.parse(raw.toString('utf8')));
    if (event.type === 'pong') {
      ws.emit('barrier');
      return;
    }
    events.push(event);
  });
  const closed = new Promise<{ code: number; reason: string }>((resolve) =>
    ws.once('close', (code: number, reason: Buffer) =>
      resolve({ code, reason: reason.toString() }),
    ),
  );
  await once(ws, 'open');
  const socket: TestSocket = {
    events,
    closed,
    presence: () =>
      events.flatMap((e) =>
        e.type === 'presence.update' ? [{ userId: e.userId, status: e.status }] : [],
      ),
    send: (event) => ws.send(typeof event === 'string' ? event : JSON.stringify(event)),
    async settle() {
      const barrier = once(ws, 'barrier');
      ws.send(JSON.stringify({ type: 'ping' }));
      await barrier;
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) {
        return;
      }
      const closing = once(ws, 'close');
      ws.close();
      await closing;
    },
  };
  await socket.settle();
  return socket;
}

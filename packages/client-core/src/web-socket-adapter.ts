import type { RealtimeSocket } from './realtime';

/** O que usamos do `WebSocket` do React Native e do navegador (API de eventos por `addEventListener`). */
export interface WebSocketLike {
  addEventListener(type: string, listener: (event: never) => void): void;
  send(data: string): void;
  close(): void;
}

/**
 * Adapta um `WebSocket` no estilo do navegador/React Native ao `RealtimeSocket` (estilo do pacote
 * `ws`, que o desktop usa): `message` entrega o texto e `close` entrega o código.
 */
export function fromWebSocket(ws: WebSocketLike): RealtimeSocket {
  return {
    on(event, cb) {
      const call = cb as (...args: unknown[]) => void;
      if (event === 'open') {
        ws.addEventListener('open', () => call());
      } else if (event === 'message') {
        ws.addEventListener('message', (e: { data: unknown }) => call(e.data));
      } else if (event === 'close') {
        ws.addEventListener('close', (e: { code: number }) => call(e.code));
      } else if (event === 'error') {
        ws.addEventListener('error', (e: unknown) => call(e));
      }
    },
    send: (data) => ws.send(data),
    close: () => ws.close(),
  };
}

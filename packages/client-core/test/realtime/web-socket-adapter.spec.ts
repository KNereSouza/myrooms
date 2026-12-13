import { describe, expect, it, vi } from 'vitest';
import { fromWebSocket, type WebSocketLike } from '../../src/realtime/web-socket-adapter';

/** `WebSocket` no estilo do navegador e do React Native: `addEventListener` com eventos. */
class FakeWebSocket implements WebSocketLike {
  sent: string[] = [];
  closed = false;
  #listeners = new Map<string, Array<(event: never) => void>>();
  addEventListener(type: string, listener: (event: never) => void): void {
    this.#listeners.set(type, [...(this.#listeners.get(type) ?? []), listener]);
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
  fire(type: string, event: object = {}) {
    for (const l of this.#listeners.get(type) ?? []) {
      (l as (e: object) => void)(event);
    }
  }
}

describe('fromWebSocket', () => {
  it('open chega sem argumentos', () => {
    const ws = new FakeWebSocket();
    const cb = vi.fn();
    fromWebSocket(ws).on('open', cb);

    ws.fire('open', { type: 'open' });

    expect(cb).toHaveBeenCalledWith();
  });

  it('message entrega só o texto (event.data)', () => {
    const ws = new FakeWebSocket();
    const cb = vi.fn();
    fromWebSocket(ws).on('message', cb);

    ws.fire('message', { data: '{"type":"pong"}' });

    expect(cb).toHaveBeenCalledWith('{"type":"pong"}');
  });

  it('close entrega o código (o 4403 de banido decide não reconectar)', () => {
    const ws = new FakeWebSocket();
    const cb = vi.fn();
    fromWebSocket(ws).on('close', cb);

    ws.fire('close', { code: 4403, reason: 'BANNED' });

    expect(cb).toHaveBeenCalledWith(4403);
  });

  it('error chega como evento', () => {
    const ws = new FakeWebSocket();
    const cb = vi.fn();
    fromWebSocket(ws).on('error', cb);

    ws.fire('error', { message: 'x' });

    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('eventos desconhecidos são ignorados', () => {
    const ws = new FakeWebSocket();

    expect(() => fromWebSocket(ws).on('upgrade', vi.fn())).not.toThrow();
  });

  it('send e close vão direto ao socket', () => {
    const ws = new FakeWebSocket();
    const adapted = fromWebSocket(ws);

    adapted.send('oi');
    adapted.close();

    expect(ws.sent).toEqual(['oi']);
    expect(ws.closed).toBe(true);
  });
});

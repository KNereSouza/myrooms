import type { ServerWsEvent } from '@myrooms/shared-types';

export interface WsSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  readonly readyState: number;
}

const OPEN = 1;

/**
 * Conexões WebSocket ativas por usuário (um usuário pode ter desktop + mobile). Cada socket guarda a
 * sessão que o abriu, para fechá-lo quando ela é encerrada.
 */
export class ConnectionRegistry {
  readonly #byUser = new Map<string, Map<WsSocket, string>>();

  add(userId: string, socket: WsSocket, sessionId: string): void {
    const sockets = this.#byUser.get(userId) ?? new Map<WsSocket, string>();
    sockets.set(socket, sessionId);
    this.#byUser.set(userId, sockets);
  }

  remove(userId: string, socket: WsSocket): boolean {
    const sockets = this.#byUser.get(userId);
    if (!sockets) {
      return false;
    }
    sockets.delete(socket);
    if (sockets.size === 0) {
      this.#byUser.delete(userId);
      return true; // última conexão do usuário
    }
    return false;
  }

  sendToUser(userId: string, event: ServerWsEvent): number {
    const payload = JSON.stringify(event);
    let delivered = 0;
    for (const socket of this.#byUser.get(userId)?.keys() ?? []) {
      if (socket.readyState === OPEN) {
        socket.send(payload);
        delivered++;
      }
    }
    return delivered;
  }

  /** Fecha os sockets das sessões dadas (sessão encerrada). Devolve quantos fechou. */
  closeSessions(
    userId: string,
    sessionIds: readonly string[],
    code: number,
    reason: string,
  ): number {
    let closed = 0;
    for (const [socket, sessionId] of [...(this.#byUser.get(userId) ?? [])]) {
      if (sessionIds.includes(sessionId)) {
        socket.close(code, reason);
        closed++;
      }
    }
    return closed;
  }

  /** Fecha todos os sockets do usuário (ex.: banido). Devolve quantos fechou. */
  closeUser(userId: string, code: number, reason: string): number {
    const sockets = [...(this.#byUser.get(userId)?.keys() ?? [])];
    for (const socket of sockets) {
      socket.close(code, reason);
    }
    return sockets.length;
  }

  isOnline(userId: string): boolean {
    return this.#byUser.has(userId);
  }
}

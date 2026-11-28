import type { ServerWsEvent } from '@myrooms/shared-types';

export interface WsSocket {
  send(data: string): void;
  readonly readyState: number;
}

const OPEN = 1;

/** Conexões WebSocket ativas por usuário (um usuário pode ter desktop + mobile). */
export class ConnectionRegistry {
  readonly #byUser = new Map<string, Set<WsSocket>>();

  add(userId: string, socket: WsSocket): void {
    const set = this.#byUser.get(userId) ?? new Set<WsSocket>();
    set.add(socket);
    this.#byUser.set(userId, set);
  }

  remove(userId: string, socket: WsSocket): boolean {
    const set = this.#byUser.get(userId);
    if (!set) {
      return false;
    }
    set.delete(socket);
    if (set.size === 0) {
      this.#byUser.delete(userId);
      return true; // última conexão do usuário
    }
    return false;
  }

  sendToUser(userId: string, event: ServerWsEvent): number {
    const payload = JSON.stringify(event);
    let delivered = 0;
    for (const socket of this.#byUser.get(userId) ?? []) {
      if (socket.readyState === OPEN) {
        socket.send(payload);
        delivered++;
      }
    }
    return delivered;
  }

  isOnline(userId: string): boolean {
    return this.#byUser.has(userId);
  }
}

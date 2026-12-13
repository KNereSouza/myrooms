import type {
  CallTransport,
  MediaOutcome,
  ScreenOutcome,
  TransportEvent,
} from '@myrooms/client-core';
import type { RoomPort } from './room-port';

/** O navegador recusou o acesso (a pessoa ou o sistema negou)? */
function isDenied(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError')
  );
}

/**
 * `CallTransport` do desktop sobre uma sala do LiveKit (atrás de `RoomPort`). Uma sala nova por
 * chamada. A chave da chamada é **copiada** para a sala e a cópia é zerada assim que o E2EE fica
 * ligado; sem E2EE ligado, não conecta.
 */
export function createLiveKitTransport(createRoom: () => RoomPort): CallTransport {
  const listeners = new Set<(event: TransportEvent) => void>();
  let room: RoomPort | null = null;
  let unsubscribeRoom: (() => void) | null = null;

  const emit = (event: TransportEvent) => {
    for (const listener of listeners) {
      listener(event);
    }
  };

  const attach = (next: RoomPort) => {
    room = next;
    unsubscribeRoom = next.subscribe((signal) => {
      if (signal.type === 'disconnected') {
        if (signal.reason !== 'left') {
          emit({ type: 'disconnected', reason: signal.reason });
        }
      } else {
        emit(signal);
      }
    });
  };

  const drop = () => {
    unsubscribeRoom?.();
    unsubscribeRoom = null;
    room = null;
  };

  const media = async (run: (r: RoomPort) => Promise<void>): Promise<MediaOutcome> => {
    if (!room) {
      return 'error';
    }
    try {
      await run(room);
      return 'ok';
    } catch (error) {
      return isDenied(error) ? 'denied' : 'error';
    }
  };

  return {
    // A tela entra na fase 9 (seletor de fontes, áudio do sistema sem eco).
    screenSupported: false,

    async enableE2ee(key) {
      const copy = new Uint8Array(key).buffer;
      const next = createRoom();
      attach(next);
      try {
        return await next.prepareE2ee(copy);
      } catch {
        return false;
      } finally {
        new Uint8Array(copy).fill(0);
      }
    },

    async connect({ url, token }) {
      if (!room) {
        return false;
      }
      try {
        await room.connect(url, token);
        return true;
      } catch {
        return false;
      }
    },

    setMicrophone: (on) => media((r) => r.setMicrophone(on)),
    setCamera: (on) => media((r) => r.setCamera(on)),
    startScreen: (): Promise<ScreenOutcome> => Promise.resolve('error'),
    stopScreen: () => Promise.resolve(),

    async disconnect() {
      const current = room;
      drop();
      await current?.disconnect();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

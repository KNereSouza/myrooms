import type { CallTransport, MediaOutcome, ScreenOutcome, TransportEvent } from './call-transport';
import type { RoomPort } from './room-port';

/** O seletor de tela do app e o aviso ao main da fonte escolhida (`setDisplayMediaRequestHandler`). */
export interface ScreenSelector {
  /** Abre o seletor; `null` = a pessoa cancelou. */
  pick(): Promise<string | null>;
  select(sourceId: string, withSystemAudio: boolean): Promise<void>;
}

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
export function createRoomTransport(
  createRoom: () => RoomPort,
  screen?: ScreenSelector,
): CallTransport {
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

  /** Escolhe a fonte, avisa o main (pedindo o áudio do sistema) e captura. */
  const share = async (current: RoomPort, selector: ScreenSelector): Promise<ScreenOutcome> => {
    const sourceId = await selector.pick();
    if (sourceId === null) {
      return 'cancelled';
    }
    await selector.select(sourceId, true);
    return current.startScreen();
  };

  return {
    screenSupported: screen !== undefined,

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
    async startScreen() {
      if (!room || !screen) {
        return 'error';
      }
      try {
        return await share(room, screen);
      } catch (error) {
        return isDenied(error) ? 'denied' : 'error';
      }
    },

    async stopScreen() {
      await room?.stopScreen();
    },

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

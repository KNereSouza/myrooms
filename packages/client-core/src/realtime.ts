import {
  type ClientWsEvent,
  type ServerWsEvent,
  type SettablePresence,
  serverWsEventSchema,
} from '@myrooms/shared-types';

/** O que usamos do `WebSocket` do pacote `ws` (e o que os testes simulam). */
export interface RealtimeSocket {
  on(event: string, cb: (...args: never[]) => void): void;
  send(data: string): void;
  close(): void;
}

export interface RealtimeOptions {
  /** Abre o socket. Pode ser assíncrono (o cookie do mobile vem de uma Promise). */
  connect: () => RealtimeSocket | Promise<RealtimeSocket>;
  onEvent: (event: ServerWsEvent) => void;
  /** `true` ao abrir, `false` ao cair ou parar. */
  onConnection: (up: boolean) => void;
  /**
   * O servidor encerrou a conexão **de vez**: a sessão acabou (`session`, 4401: foi encerrada em
   * outro aparelho) ou a conta foi banida (`banned`, 4403). Não reconectamos; o app vai ao login.
   */
  onEnded?: (reason: 'session' | 'banned') => void;
}

/** O servidor expira a presença em 60 s sem `ping`: mandamos a cada 25 s. */
const PING_MS = 25_000;
const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 30_000;
/** Fechamentos do servidor que não se resolvem tentando de novo. */
const CLOSE_SESSION_ENDED = 4401;
const CLOSE_BANNED = 4403;

function endedReason(code: number | undefined): 'session' | 'banned' | null {
  if (code === CLOSE_SESSION_ENDED) {
    return 'session';
  }
  return code === CLOSE_BANNED ? 'banned' : null;
}

/**
 * Conexão em tempo real do app (`/ws`). Vive no **processo main**, porque o cookie de sessão só
 * existe lá (ADR 008). Reconecta com espera crescente, mantém o `ping` e repete a presença que o
 * usuário escolheu (o servidor sempre começa uma conexão nova como `online`).
 */
export function createRealtime(opts: RealtimeOptions) {
  let socket: RealtimeSocket | null = null;
  let running = false;
  let up = false;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let choice: SettablePresence = 'online';
  /** Identifica a tentativa em curso: `stop` e novas tentativas invalidam as anteriores. */
  let generation = 0;

  const send = (event: object) => socket?.send(JSON.stringify(event));

  const setUp = (next: boolean) => {
    if (up !== next) {
      up = next;
      opts.onConnection(next);
    }
  };

  const clearTimers = () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const handleMessage = (raw: unknown) => {
    let json: unknown;
    try {
      json = JSON.parse(String(raw));
    } catch {
      return;
    }
    const parsed = serverWsEventSchema.safeParse(json);
    if (parsed.success) {
      opts.onEvent(parsed.data);
    }
  };

  const scheduleRetry = () => {
    const wait = Math.min(BACKOFF_BASE_MS * 2 ** attempt, BACKOFF_MAX_MS);
    attempt++;
    retryTimer = setTimeout(open, wait);
  };

  const attach = (current: RealtimeSocket) => {
    socket = current;
    current.on('open', () => {
      attempt = 0;
      setUp(true);
      if (choice !== 'online') {
        send({ type: 'presence.set', status: choice });
      }
      pingTimer = setInterval(() => send({ type: 'ping' }), PING_MS);
    });
    current.on('message', handleMessage);
    // O `close` sempre vem depois do `error`; é ele que decide reconectar.
    current.on('error', () => undefined);
    current.on('close', (code?: number) => {
      if (socket !== current) {
        return;
      }
      socket = null;
      clearTimers();
      setUp(false);
      const ended = endedReason(code);
      if (ended) {
        running = false;
        opts.onEnded?.(ended);
      }
      if (running) {
        scheduleRetry();
      }
    });
  };

  function open(): void {
    const mine = ++generation;
    let result: RealtimeSocket | Promise<RealtimeSocket>;
    try {
      result = opts.connect();
    } catch {
      scheduleRetry();
      return;
    }
    if (!(result instanceof Promise)) {
      attach(result);
      return;
    }
    result.then(
      (opened) => {
        if (running && mine === generation) {
          attach(opened);
        } else {
          opened.close(); // `stop` chegou antes do socket
        }
      },
      () => {
        if (running && mine === generation) {
          scheduleRetry();
        }
      },
    );
  }

  return {
    start(): void {
      if (running) {
        return;
      }
      running = true;
      open();
    },
    stop(): void {
      running = false;
      choice = 'online';
      clearTimers();
      const current = socket;
      socket = null;
      current?.close();
      setUp(false);
    },
    /** Envia um evento de chat. `false` se não há conexão aberta (nada foi enviado). */
    send(event: ClientWsEvent): boolean {
      if (!up) {
        return false;
      }
      send(event);
      return true;
    },
    /** Guarda a escolha (para repetir ao reconectar) e envia agora, se estiver conectado. */
    setPresence(status: SettablePresence): void {
      choice = status;
      if (up) {
        send({ type: 'presence.set', status });
      }
    },
  };
}

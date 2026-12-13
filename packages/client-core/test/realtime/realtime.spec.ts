import type { ServerWsEvent } from '@myrooms/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealtime, type RealtimeSocket } from '../../src/realtime/realtime';

/** Socket falso: guarda o que foi enviado e deixa o teste disparar open/message/close. */
class FakeSocket implements RealtimeSocket {
  sent: string[] = [];
  closed = false;
  #handlers: Record<string, Array<(...args: never[]) => void>> = {};
  on(event: string, cb: (...args: never[]) => void): void {
    this.#handlers[event] = [...(this.#handlers[event] ?? []), cb];
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
  emit(event: string, ...args: unknown[]): void {
    for (const cb of this.#handlers[event] ?? []) {
      (cb as (...a: unknown[]) => void)(...args);
    }
  }
  open() {
    this.emit('open');
  }
  receive(payload: unknown) {
    this.emit('message', typeof payload === 'string' ? payload : JSON.stringify(payload));
  }
  drop(code = 1006) {
    this.emit('close', code);
  }
}

let sockets: FakeSocket[];
let events: ServerWsEvent[];
let statuses: boolean[];

function setup() {
  const rt = createRealtime({
    connect: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    onEvent: (e) => events.push(e),
    onConnection: (up) => statuses.push(up),
  });
  return rt;
}

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  events = [];
  statuses = [];
});
afterEach(() => vi.useRealTimers());

const last = () => sockets.at(-1) as FakeSocket;
const sentTypes = (s: FakeSocket) => s.sent.map((m) => JSON.parse(m).type);

describe('conexão', () => {
  it('start abre um socket e avisa que está conectado ao abrir', () => {
    const rt = setup();
    rt.start();
    expect(sockets).toHaveLength(1);
    expect(statuses).toEqual([]);

    last().open();

    expect(statuses).toEqual([true]);
  });

  it('start duas vezes não abre dois sockets', () => {
    const rt = setup();
    rt.start();
    rt.start();
    expect(sockets).toHaveLength(1);
  });

  it('entrega eventos válidos e ignora lixo sem cair', () => {
    const rt = setup();
    rt.start();
    last().open();

    last().receive({ type: 'presence.update', userId: 'u1', status: 'online' });
    last().receive('isto não é json');
    last().receive({ type: 'hack' });
    last().receive({ type: 'pong' });

    expect(events).toEqual([
      { type: 'presence.update', userId: 'u1', status: 'online' },
      { type: 'pong' },
    ]);
  });

  it('stop fecha o socket, avisa desconectado e não reconecta', () => {
    const rt = setup();
    rt.start();
    last().open();

    rt.stop();
    vi.advanceTimersByTime(120_000);

    expect(last().closed).toBe(true);
    expect(statuses).toEqual([true, false]);
    expect(sockets).toHaveLength(1);
  });
});

describe('ping', () => {
  it('manda ping a cada 25 s enquanto aberto (o prazo da presença é 60 s)', () => {
    const rt = setup();
    rt.start();
    last().open();

    vi.advanceTimersByTime(25_000);
    vi.advanceTimersByTime(25_000);

    expect(sentTypes(last())).toEqual(['ping', 'ping']);
  });

  it('não manda ping depois de cair', () => {
    const rt = setup();
    rt.start();
    const first = last();
    first.open();
    first.drop();

    vi.advanceTimersByTime(25_000);

    expect(sentTypes(first)).toEqual([]);
  });
});

describe('ping depois de reconectar', () => {
  it('só há um relógio de ping: o da conexão antiga não sobra', () => {
    const rt = setup();
    rt.start();
    last().open();
    last().drop();
    vi.advanceTimersByTime(1000);
    last().open();

    vi.advanceTimersByTime(25_000);

    expect(sentTypes(last())).toEqual(['ping']);
  });
});

describe('reconexão', () => {
  it('reconecta com espera crescente (1 s, 2 s, 4 s ...) até o teto de 30 s', () => {
    const rt = setup();
    rt.start();
    const waits: number[] = [];
    for (let i = 0; i < 7; i++) {
      const before = sockets.length;
      last().drop();
      let waited = 0;
      while (sockets.length === before) {
        vi.advanceTimersByTime(500);
        waited += 500;
      }
      waits.push(waited);
    }

    expect(waits).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]);
  });

  it('abrir com sucesso zera a espera', () => {
    const rt = setup();
    rt.start();
    last().drop();
    vi.advanceTimersByTime(1000);
    last().drop();
    vi.advanceTimersByTime(2000);
    last().open();
    last().drop();

    vi.advanceTimersByTime(999);
    expect(sockets).toHaveLength(3);
    vi.advanceTimersByTime(1);

    expect(sockets).toHaveLength(4);
  });

  it('avisa desconectado ao cair e conectado ao voltar', () => {
    const rt = setup();
    rt.start();
    last().open();

    last().drop();
    vi.advanceTimersByTime(1000);
    last().open();

    expect(statuses).toEqual([true, false, true]);
  });

  it('banido (4403) não tenta de novo', () => {
    const rt = setup();
    rt.start();
    last().open();

    last().drop(4403);
    vi.advanceTimersByTime(120_000);

    expect(sockets).toHaveLength(1);
  });

  it('stop durante a espera cancela a reconexão', () => {
    const rt = setup();
    rt.start();
    last().drop();

    rt.stop();
    vi.advanceTimersByTime(120_000);

    expect(sockets).toHaveLength(1);
  });

  it('erro do socket não derruba o processo', () => {
    const rt = setup();
    rt.start();

    expect(() => last().emit('error', new Error('ECONNREFUSED'))).not.toThrow();
  });
});

describe('presença escolhida pelo usuário', () => {
  it('manda presence.set se estiver aberto', () => {
    const rt = setup();
    rt.start();
    last().open();

    rt.setPresence('away');

    expect(last().sent.map((m) => JSON.parse(m))).toEqual([
      { type: 'presence.set', status: 'away' },
    ]);
  });

  it('antes de abrir não envia; ao abrir manda o que foi escolhido', () => {
    const rt = setup();
    rt.start();
    rt.setPresence('away');
    expect(last().sent).toEqual([]);

    last().open();

    expect(sentTypes(last())).toEqual(['presence.set']);
  });

  it('depois de reconectar, repete a escolha (o servidor volta online)', () => {
    const rt = setup();
    rt.start();
    last().open();
    rt.setPresence('away');
    last().drop();
    vi.advanceTimersByTime(1000);

    last().open();

    expect(last().sent.map((m) => JSON.parse(m))).toEqual([
      { type: 'presence.set', status: 'away' },
    ]);
  });

  it('online (o padrão do servidor) não precisa ser reenviado ao reconectar', () => {
    const rt = setup();
    rt.start();
    last().open();
    rt.setPresence('online');
    last().drop();
    vi.advanceTimersByTime(1000);

    last().open();

    expect(last().sent).toEqual([]);
  });

  it('depois de stop (sair da conta) a escolha não vaza para o próximo usuário', () => {
    const rt = setup();
    rt.start();
    last().open();
    rt.setPresence('away');
    rt.stop();

    rt.start();
    last().open();

    expect(last().sent).toEqual([]);
  });
});

describe('connect assíncrono (o cookie do mobile vem de uma Promise)', () => {
  function setupAsync() {
    const pendings: Array<(s: FakeSocket) => void> = [];
    const rt = createRealtime({
      connect: () =>
        new Promise<RealtimeSocket>((resolve) => {
          pendings.push((s) => {
            sockets.push(s);
            resolve(s);
          });
        }),
      onEvent: (e) => events.push(e),
      onConnection: (up) => statuses.push(up),
    });
    return { rt, pendings };
  }
  const flush = () => vi.advanceTimersByTimeAsync(0);

  it('usa o socket quando a Promise resolve', async () => {
    const { rt, pendings } = setupAsync();
    rt.start();

    pendings[0]?.(new FakeSocket());
    await flush();
    last().open();

    expect(statuses).toEqual([true]);
  });

  it('stop antes de a Promise resolver: o socket que chegar é fechado e não conecta', async () => {
    const { rt, pendings } = setupAsync();
    rt.start();
    rt.stop();

    pendings[0]?.(new FakeSocket());
    await flush();

    expect(last().closed).toBe(true);
    last().open();
    expect(statuses).toEqual([]);
    vi.advanceTimersByTime(120_000);
    expect(pendings).toHaveLength(1);
  });

  it('start, stop e start com a primeira Promise ainda pendente: só o socket da segunda vale', async () => {
    const { rt, pendings } = setupAsync();
    rt.start();
    rt.stop();
    rt.start();
    const stale = new FakeSocket();
    const fresh = new FakeSocket();

    pendings[0]?.(stale);
    pendings[1]?.(fresh);
    await flush();

    expect(stale.closed).toBe(true);
    expect(fresh.closed).toBe(false);
    fresh.open();
    expect(statuses).toEqual([true]);
  });

  it('start duas vezes enquanto espera não pede dois sockets', () => {
    const { rt, pendings } = setupAsync();
    rt.start();
    rt.start();

    expect(pendings).toHaveLength(1);
  });

  it('falha ao obter o socket (cookie indisponível) tenta de novo com espera', async () => {
    let calls = 0;
    const rt = createRealtime({
      connect: () => {
        calls++;
        return Promise.reject(new Error('sem cookie'));
      },
      onEvent: () => undefined,
      onConnection: () => undefined,
    });
    rt.start();
    await flush();
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toBe(3);
  });

  it('stop cancela a nova tentativa depois de uma falha', async () => {
    let calls = 0;
    const rt = createRealtime({
      connect: () => {
        calls++;
        return Promise.reject(new Error('sem cookie'));
      },
      onEvent: () => undefined,
      onConnection: () => undefined,
    });
    rt.start();
    await flush();

    rt.stop();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(calls).toBe(1);
  });
});

describe('conexão encerrada de vez pelo servidor', () => {
  function setupEnded() {
    const ended: string[] = [];
    const rt = createRealtime({
      connect: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
      onEvent: (e) => events.push(e),
      onConnection: (up) => statuses.push(up),
      onEnded: (reason) => ended.push(reason),
    });
    return { rt, ended };
  }

  it('4401 (sessão encerrada): não reconecta e avisa que a sessão acabou', () => {
    const { rt, ended } = setupEnded();
    rt.start();
    last().open();

    last().emit('close', 4401);
    vi.advanceTimersByTime(120_000);

    expect(sockets).toHaveLength(1);
    expect(ended).toEqual(['session']);
    expect(statuses.at(-1)).toBe(false);
  });

  it('4403 (banido): não reconecta e avisa que foi banido', () => {
    const { rt, ended } = setupEnded();
    rt.start();
    last().open();

    last().emit('close', 4403);
    vi.advanceTimersByTime(120_000);

    expect(sockets).toHaveLength(1);
    expect(ended).toEqual(['banned']);
  });

  it('queda comum (1006) continua reconectando e não avisa nada', () => {
    const { rt, ended } = setupEnded();
    rt.start();
    last().open();

    last().emit('close', 1006);
    vi.advanceTimersByTime(1000);

    expect(sockets).toHaveLength(2);
    expect(ended).toEqual([]);
  });

  it('stop depois de encerrada não avisa de novo', () => {
    const { rt, ended } = setupEnded();
    rt.start();
    last().open();
    last().emit('close', 4401);

    rt.stop();

    expect(ended).toEqual(['session']);
  });
});

describe('casos de borda da conexão', () => {
  it('connect síncrono que lança: tenta de novo com espera, sem derrubar o app', () => {
    let calls = 0;
    const rt = createRealtime({
      connect: () => {
        calls++;
        throw new Error('sem cookie ainda');
      },
      onEvent: () => undefined,
      onConnection: () => undefined,
    });

    rt.start();
    expect(calls).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(calls).toBe(2);
    rt.stop();
    vi.advanceTimersByTime(60_000);
    expect(calls).toBe(2);
  });

  it('close de um socket que já foi substituído não mexe na conexão atual', () => {
    const rt = createRealtime({
      connect: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
      onEvent: () => undefined,
      onConnection: (up) => statuses.push(up),
    });
    rt.start();
    const first = last();
    first.open();
    first.emit('close', 1006);
    vi.advanceTimersByTime(1000);
    const second = last();
    second.open();
    const before = statuses.length;

    first.emit('close', 1006);

    expect(statuses).toHaveLength(before);
    expect(sockets).toHaveLength(2);
  });
});

describe('send (eventos de chat)', () => {
  it('manda o evento se estiver aberto e devolve true', () => {
    const rt = setup();
    rt.start();
    last().open();

    const ok = rt.send({ type: 'typing', roomId: '7c9e6679-7425-40de-944b-e07fc1f90ae7' });

    expect(ok).toBe(true);
    expect(JSON.parse(last().sent.at(-1) ?? '')).toMatchObject({ type: 'typing' });
  });

  it('sem conexão (nunca abriu, caiu ou parou) devolve false e não envia', () => {
    const rt = setup();
    const event = { type: 'typing', roomId: '7c9e6679-7425-40de-944b-e07fc1f90ae7' } as const;
    expect(rt.send(event)).toBe(false);
    rt.start();
    expect(rt.send(event)).toBe(false);
    last().open();
    last().drop();
    expect(rt.send(event)).toBe(false);
    expect(last().sent).toEqual([]);
  });
});

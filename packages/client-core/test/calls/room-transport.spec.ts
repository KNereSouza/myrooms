import { describe, expect, it, vi } from 'vitest';
import type { TransportEvent } from '../../src/calls/call-transport';
import type { RoomPort, RoomSignal } from '../../src/calls/room-port';
import { createRoomTransport } from '../../src/calls/room-transport';

/** Spec `chamadas.md`, itens 34, 35, 41 a 46, 58 e 59: o adaptador sobre uma sala falsa. */
function fakeRoom(
  screenOrder: string[] | null,
  over: Partial<{
    e2ee: boolean;
    failConnect: boolean;
    failMic: unknown;
    failCam: unknown;
    screenResult: 'ok' | 'ok-without-system-audio' | 'ok-audio-unconfirmed';
    failScreen: unknown;
  }> = {},
) {
  let listener: ((s: RoomSignal) => void) | null = null;
  const calls: string[] = [];
  const room = {
    keyBytes: null as ArrayBuffer | null,
    calls,
    prepareE2ee: vi.fn((key: ArrayBuffer) => {
      calls.push('e2ee');
      room.keyBytes = key;
      return Promise.resolve(over.e2ee ?? true);
    }),
    connect: vi.fn(() => {
      calls.push('connect');
      return over.failConnect ? Promise.reject(new Error('sem rede')) : Promise.resolve();
    }),
    setMicrophone: vi.fn((_on: boolean) =>
      over.failMic ? Promise.reject(over.failMic) : Promise.resolve(),
    ),
    setCamera: vi.fn((_on: boolean) =>
      over.failCam ? Promise.reject(over.failCam) : Promise.resolve(),
    ),
    startScreen: vi.fn(() => {
      screenOrder?.push('capture');
      return over.failScreen
        ? Promise.reject(over.failScreen)
        : Promise.resolve(over.screenResult ?? 'ok');
    }),
    stopScreen: vi.fn(() => Promise.resolve()),
    disconnect: vi.fn(() => {
      calls.push('disconnect');
      return Promise.resolve();
    }),
    subscribe: vi.fn((l: (s: RoomSignal) => void) => {
      listener = l;
      return () => {
        listener = null;
      };
    }),
    emit: (s: RoomSignal) => listener?.(s),
  } satisfies RoomPort & Record<string, unknown>;
  return room;
}

function setup(over: NonNullable<Parameters<typeof fakeRoom>[1]> & { pick?: string | null } = {}) {
  const order: string[] = [];
  const room = fakeRoom(order, over);
  const createRoom = vi.fn(() => room);
  const screen = {
    order,
    pick: vi.fn(() => {
      order.push('pick');
      return Promise.resolve(over.pick ?? null);
    }),
    select: vi.fn((_id: string, _audio: boolean) => {
      order.push('select');
      return Promise.resolve();
    }),
  };
  const transport = createRoomTransport(createRoom, screen);
  const events: TransportEvent[] = [];
  const off = transport.subscribe((e) => events.push(e));
  return { transport, room, createRoom, events, off, screen };
}
const newKey = () => new Uint8Array(32).fill(9);

describe('enableE2ee e connect', () => {
  it('34/59. liga o E2EE antes de conectar, com a chave copiada e depois zerada', async () => {
    const t = setup();
    const k = newKey();

    expect(await t.transport.enableE2ee(k)).toBe(true);
    expect(await t.transport.connect({ url: 'wss://x', token: 't' })).toBe(true);

    expect(t.room.calls).toEqual(['e2ee', 'connect']);
    expect(t.room.connect).toHaveBeenCalledWith('wss://x', 't');
    expect([...new Uint8Array(t.room.keyBytes ?? new ArrayBuffer(0))].every((b) => b === 0)).toBe(
      true,
    );
    expect([...k].every((b) => b === 9)).toBe(true);
  });

  it('35. a sala não conseguiu ligar o E2EE: false', async () => {
    const t = setup({ e2ee: false });

    expect(await t.transport.enableE2ee(newKey())).toBe(false);
  });

  it('35. a preparação do E2EE lançou: false, sem propagar', async () => {
    const t = setup();
    t.room.prepareE2ee.mockRejectedValueOnce(new Error('worker não abriu'));

    expect(await t.transport.enableE2ee(newKey())).toBe(false);
  });

  it('conectar sem ter ligado o E2EE: recusa (nunca chamada sem cifra)', async () => {
    const t = setup();

    expect(await t.transport.connect({ url: 'wss://x', token: 't' })).toBe(false);
    expect(t.room.connect).not.toHaveBeenCalled();
  });

  it('falha ao conectar: false', async () => {
    const t = setup({ failConnect: true });
    await t.transport.enableE2ee(newKey());

    expect(await t.transport.connect({ url: 'wss://x', token: 't' })).toBe(false);
  });

  it('uma sala nova por chamada', async () => {
    const t = setup();

    await t.transport.enableE2ee(newKey());
    await t.transport.disconnect();
    await t.transport.enableE2ee(newKey());

    expect(t.createRoom).toHaveBeenCalledTimes(2);
  });
});

describe('microfone e câmera (41, 42, 58)', () => {
  const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });

  it('liga e desliga: ok', async () => {
    const t = setup();
    await t.transport.enableE2ee(newKey());

    expect(await t.transport.setMicrophone(true)).toBe('ok');
    expect(await t.transport.setCamera(true)).toBe('ok');
    expect(t.room.setMicrophone).toHaveBeenCalledWith(true);
    expect(t.room.setCamera).toHaveBeenCalledWith(true);
  });

  it('58. o macOS negou: denied (a mensagem com o caminho é do store)', async () => {
    const t = setup({ failMic: denied, failCam: denied });
    await t.transport.enableE2ee(newKey());

    expect(await t.transport.setMicrophone(true)).toBe('denied');
    expect(await t.transport.setCamera(true)).toBe('denied');
  });

  it('outro erro (aparelho ocupado): error', async () => {
    const t = setup({ failMic: new Error('NotReadableError'), failCam: 'texto solto' });
    await t.transport.enableE2ee(newKey());

    expect(await t.transport.setMicrophone(true)).toBe('error');
    expect(await t.transport.setCamera(true)).toBe('error');
  });

  it('fora da chamada (sem sala): error, sem lançar', async () => {
    const t = setup();

    expect(await t.transport.setMicrophone(true)).toBe('error');
    expect(await t.transport.setCamera(true)).toBe('error');
  });
});

describe('eventos da sala', () => {
  it('40/44/45/46. participantes, reconexão e queda chegam como eventos do transporte', async () => {
    const t = setup();
    await t.transport.enableE2ee(newKey());
    const people = [
      { id: 'me', microphone: true, camera: false, screen: false, speaking: false, keyless: false },
    ];

    t.room.emit({ type: 'participants', participants: people });
    t.room.emit({ type: 'reconnecting' });
    t.room.emit({ type: 'reconnected' });
    t.room.emit({ type: 'disconnected', reason: 'duplicate' });
    t.room.emit({ type: 'disconnected', reason: 'lost' });

    expect(t.events).toEqual([
      { type: 'participants', participants: people },
      { type: 'reconnecting' },
      { type: 'reconnected' },
      { type: 'disconnected', reason: 'duplicate' },
      { type: 'disconnected', reason: 'lost' },
    ]);
  });

  it('a saída que nós pedimos não vira evento de queda', async () => {
    const t = setup();
    await t.transport.enableE2ee(newKey());

    t.room.emit({ type: 'disconnected', reason: 'left' });

    expect(t.events).toEqual([]);
  });

  it('quem deixou de ouvir não recebe mais nada', async () => {
    const t = setup();
    await t.transport.enableE2ee(newKey());
    t.off();

    t.room.emit({ type: 'reconnecting' });

    expect(t.events).toEqual([]);
  });
});

describe('disconnect (47, 69)', () => {
  it('desconecta a sala, solta a escuta e esquece a sala', async () => {
    const t = setup();
    await t.transport.enableE2ee(newKey());

    await t.transport.disconnect();
    t.room.emit({ type: 'reconnecting' });

    expect(t.room.disconnect).toHaveBeenCalledOnce();
    expect(t.events).toEqual([]);
    expect(await t.transport.setMicrophone(true)).toBe('error');
  });

  it('sem sala: não faz nada', async () => {
    const t = setup();

    await expect(t.transport.disconnect()).resolves.toBeUndefined();
  });
});

describe('sem seletor de tela (iOS)', () => {
  it('75. não compartilha tela: screenSupported false e startScreen devolve erro sem tocar na sala', async () => {
    const room = fakeRoom(null);
    const transport = createRoomTransport(() => room);
    await transport.enableE2ee(newKey());

    expect(transport.screenSupported).toBe(false);
    expect(await transport.startScreen()).toBe('error');
    expect(room.startScreen).not.toHaveBeenCalled();
  });
});

describe('tela (60, 61, 62, 63, 65, 68)', () => {
  const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });

  it('60/61/62. escolhe a fonte, avisa o main (pedindo o áudio) e só então captura', async () => {
    const t = setup({ pick: 'screen:1:0' });
    await t.transport.enableE2ee(newKey());

    expect(await t.transport.startScreen()).toBe('ok');

    expect(t.screen.select).toHaveBeenCalledWith('screen:1:0', true);
    expect(t.screen.order).toEqual(['pick', 'select', 'capture']);
  });

  it('60. fechar o seletor: cancelado, sem avisar o main nem capturar', async () => {
    const t = setup({ pick: null });
    await t.transport.enableE2ee(newKey());

    expect(await t.transport.startScreen()).toBe('cancelled');

    expect(t.screen.select).not.toHaveBeenCalled();
    expect(t.room.startScreen).not.toHaveBeenCalled();
  });

  it('63/65. só vídeo: o aviso de por que não há áudio do sistema vem do resultado', async () => {
    const t = setup({ pick: 'screen:1:0', screenResult: 'ok-without-system-audio' });
    await t.transport.enableE2ee(newKey());
    expect(await t.transport.startScreen()).toBe('ok-without-system-audio');

    const u = setup({ pick: 'screen:1:0', screenResult: 'ok-audio-unconfirmed' });
    await u.transport.enableE2ee(newKey());
    expect(await u.transport.startScreen()).toBe('ok-audio-unconfirmed');
  });

  it('68. o sistema negou a gravação de tela: denied; outro erro: error', async () => {
    const t = setup({ pick: 'screen:1:0', failScreen: denied });
    await t.transport.enableE2ee(newKey());
    expect(await t.transport.startScreen()).toBe('denied');

    const u = setup({ pick: 'screen:1:0', failScreen: new Error('boom') });
    await u.transport.enableE2ee(newKey());
    expect(await u.transport.startScreen()).toBe('error');
  });

  it('fora da chamada: error, sem abrir o seletor', async () => {
    const t = setup({ pick: 'screen:1:0' });

    expect(await t.transport.startScreen()).toBe('error');
    expect(t.screen.pick).not.toHaveBeenCalled();
  });

  it('parar a tela para a captura; o sistema parando vira screen-ended', async () => {
    const t = setup({ pick: 'screen:1:0' });
    await t.transport.enableE2ee(newKey());

    await t.transport.stopScreen();
    t.room.emit({ type: 'screen-ended' });

    expect(t.room.stopScreen).toHaveBeenCalledOnce();
    expect(t.events).toEqual([{ type: 'screen-ended' }]);
  });

  it('parar sem sala: não faz nada; compartilhar tela é suportado', async () => {
    const t = setup({ pick: null });

    await expect(t.transport.stopScreen()).resolves.toBeUndefined();
    expect(t.transport.screenSupported).toBe(true);
  });
});

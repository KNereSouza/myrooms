import type { TransportEvent } from '@myrooms/client-core';
import { describe, expect, it, vi } from 'vitest';
import { createLiveKitTransport } from './livekit-transport';
import type { RoomPort, RoomSignal } from './room-port';

/** Spec `chamadas.md`, itens 34, 35, 41 a 46, 58 e 59: o adaptador sobre uma sala falsa. */
function fakeRoom(
  over: Partial<{ e2ee: boolean; failConnect: boolean; failMic: unknown; failCam: unknown }> = {},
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

function setup(over: Parameters<typeof fakeRoom>[0] = {}) {
  const room = fakeRoom(over);
  const createRoom = vi.fn(() => room);
  const transport = createLiveKitTransport(createRoom);
  const events: TransportEvent[] = [];
  const off = transport.subscribe((e) => events.push(e));
  return { transport, room, createRoom, events, off };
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

describe('tela (fase 9)', () => {
  it('ainda não compartilha: screenSupported false e startScreen devolve erro', async () => {
    const t = setup();

    expect(t.transport.screenSupported).toBe(false);
    expect(await t.transport.startScreen()).toBe('error');
    await expect(t.transport.stopScreen()).resolves.toBeUndefined();
  });
});

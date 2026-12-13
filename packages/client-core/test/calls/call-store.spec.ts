import type { ServerWsEvent } from '@myrooms/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResult } from '../../src/api/api-result';
import type { CallsApi } from '../../src/api/calls-api';
import { createCallStore } from '../../src/calls/call-store';
import type {
  CallTransport,
  MediaOutcome,
  ScreenOutcome,
  TransportEvent,
} from '../../src/calls/call-transport';

/** Spec `chamadas.md`, itens 34 a 51: a regra da chamada no cliente, com transporte falso. */
const ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const OTHER = '3b241101-e2bb-4255-8caf-4136c566a962';
const TOKEN = { url: 'wss://live.test', token: 'jwt-secreto', expiresAt: '2026-12-12T10:02:00Z' };
const ok = <T>(data: T): Promise<ApiResult<T>> => Promise.resolve({ ok: true, data });
const fail = (status: number | null, code?: string): Promise<ApiResult<never>> =>
  Promise.resolve(code ? { ok: false, status, code } : { ok: false, status });

const NAMES: Record<string, string> = { me: 'Ana', bia: 'Bia', caio: 'Caio' };

function fakeTransport(over: Partial<{ screenSupported: boolean }> = {}) {
  let listener: ((e: TransportEvent) => void) | null = null;
  const calls: string[] = [];
  const t = {
    screenSupported: over.screenSupported ?? true,
    enabledKey: null as Uint8Array | null,
    e2ee: true,
    connectResult: true,
    mic: 'ok' as MediaOutcome,
    cam: 'ok' as MediaOutcome,
    screen: 'ok' as ScreenOutcome,
    connectGate: null as Promise<void> | null,
    unsubscribed: 0,
    enableE2ee: vi.fn((key: Uint8Array) => {
      calls.push('e2ee');
      t.enabledKey = key;
      return Promise.resolve(t.e2ee);
    }),
    connect: vi.fn(async () => {
      calls.push('connect');
      await t.connectGate;
      return t.connectResult;
    }),
    setMicrophone: vi.fn((_on: boolean) => Promise.resolve(t.mic)),
    setCamera: vi.fn((_on: boolean) => Promise.resolve(t.cam)),
    startScreen: vi.fn(() => Promise.resolve(t.screen)),
    stopScreen: vi.fn(() => Promise.resolve()),
    disconnect: vi.fn(() => {
      calls.push('disconnect');
      return Promise.resolve();
    }),
    subscribe: vi.fn((l: (e: TransportEvent) => void) => {
      listener = l;
      return () => {
        t.unsubscribed++;
        listener = null;
      };
    }),
    emit: (e: TransportEvent) => listener?.(e),
    calls,
  };
  return t satisfies CallTransport & Record<string, unknown>;
}

const me = (over: object = {}) => ({
  id: 'me',
  microphone: true,
  camera: false,
  screen: false,
  speaking: false,
  keyless: false,
  ...over,
});
const bia = (over: object = {}) => ({ ...me({ id: 'bia', microphone: true }), ...over });

function setup(opts: { transport?: ReturnType<typeof fakeTransport> } = {}) {
  const transport = opts.transport ?? fakeTransport();
  const key = new Uint8Array(32).fill(7);
  const api = {
    token: vi.fn<CallsApi['token']>(() => ok(TOKEN)),
    active: vi.fn<CallsApi['active']>(() => ok({ calls: [] })),
  };
  const keys = {
    callKey: vi.fn(() =>
      Promise.resolve<{ keyVersion: number; key: Uint8Array<ArrayBuffer> } | null>({
        keyVersion: 3,
        key,
      }),
    ),
    refreshRoom: vi.fn(() => Promise.resolve(true)),
  };
  const store = createCallStore({
    api,
    transport,
    keys,
    selfId: () => 'me',
    name: (_room, id) => NAMES[id] ?? 'alguém',
  });
  return { store, state: () => store.getState(), api, keys, transport, key };
}
type Setup = ReturnType<typeof setup>;

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => vi.useRealTimers());

const joined = async (t: Setup) => {
  await t.state().join(ROOM);
  t.transport.emit({ type: 'participants', participants: [me(), bia()] });
};

describe('entrar na chamada', () => {
  it('34. token com a versão atual, E2EE ligado ANTES de conectar, microfone ligado e câmera desligada', async () => {
    const t = setup();

    await t.state().join(ROOM);

    expect(t.api.token).toHaveBeenCalledWith(ROOM, 3);
    expect(t.transport.calls).toEqual(['e2ee', 'connect']);
    expect(t.transport.connect).toHaveBeenCalledWith({ url: TOKEN.url, token: TOKEN.token });
    expect(t.state()).toMatchObject({
      status: 'connected',
      roomId: ROOM,
      microphone: true,
      camera: false,
      screen: false,
      message: null,
    });
    expect(t.transport.setMicrophone).toHaveBeenCalledWith(true);
    expect(t.transport.setCamera).not.toHaveBeenCalled();
  });

  it('34. passa por connecting antes de connected', async () => {
    const t = setup();
    const seen: string[] = [];
    t.store.subscribe((s) => seen.push(s.status));

    await t.state().join(ROOM);

    expect(seen[0]).toBe('connecting');
    expect(seen.at(-1)).toBe('connected');
  });

  it('35. sem E2EE não conecta: "não deu para proteger a chamada."', async () => {
    const t = setup();
    t.transport.e2ee = false;

    await t.state().join(ROOM);

    expect(t.transport.connect).not.toHaveBeenCalled();
    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'não deu para proteger a chamada.',
      canRejoin: true,
    });
  });

  it('36. 409 STALE_KEY_VERSION: recarrega a sala e tenta uma vez; dá certo', async () => {
    const t = setup();
    t.api.token.mockResolvedValueOnce({ ok: false, status: 409, code: 'STALE_KEY_VERSION' });

    await t.state().join(ROOM);

    expect(t.keys.refreshRoom).toHaveBeenCalledWith(ROOM);
    expect(t.api.token).toHaveBeenCalledTimes(2);
    expect(t.state().status).toBe('connected');
  });

  it('36. 409 de novo: erro em texto, só uma recarga', async () => {
    const t = setup();
    t.api.token.mockResolvedValue({ ok: false, status: 409, code: 'STALE_KEY_VERSION' });

    await t.state().join(ROOM);

    expect(t.keys.refreshRoom).toHaveBeenCalledTimes(1);
    expect(t.api.token).toHaveBeenCalledTimes(2);
    expect(t.state()).toMatchObject({ status: 'ended', message: 'a sala mudou. tente de novo.' });
  });

  it('37. já em uma chamada de outra sala: aviso, sem pedir token', async () => {
    const t = setup();
    await t.state().join(ROOM);
    t.api.token.mockClear();

    await t.state().join(OTHER);

    expect(t.api.token).not.toHaveBeenCalled();
    expect(t.state()).toMatchObject({
      roomId: ROOM,
      status: 'connected',
      notice: 'você já está em uma chamada.',
    });
  });

  it('entrar de novo na mesma sala enquanto já está nela não faz nada', async () => {
    const t = setup();
    await t.state().join(ROOM);
    t.api.token.mockClear();

    await t.state().join(ROOM);

    expect(t.api.token).not.toHaveBeenCalled();
    expect(t.state().notice).toBeNull();
  });

  it('cofre trancado ou sala fechada (sem chave): pede para destrancar, sem token', async () => {
    const t = setup();
    t.keys.callKey.mockResolvedValue(null);

    await t.state().join(ROOM);

    expect(t.api.token).not.toHaveBeenCalled();
    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'abra a sala e destranque o cofre para entrar.',
    });
  });

  it('o transporte não conecta: erro em texto e a chave já está zerada', async () => {
    const t = setup();
    t.transport.connectResult = false;

    await t.state().join(ROOM);

    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'não deu para conectar à chamada.',
      canRejoin: true,
    });
    expect(t.transport.disconnect).toHaveBeenCalled();
  });

  it.each([
    [401, undefined, 'sua sessão expirou. entre de novo.'],
    [403, 'NOT_FRIENDS', 'vocês não são mais amigos.'],
    [404, 'NOT_FOUND', 'essa sala não existe mais.'],
    [429, 'RATE_LIMITED', 'muitos pedidos. espere um instante.'],
    [503, 'CALLS_UNAVAILABLE', 'as chamadas estão indisponíveis agora.'],
    [null, undefined, 'sem conexão. tente de novo.'],
    [500, undefined, 'não deu para entrar na chamada.'],
  ])('49. token %s: mensagem própria', async (status, code, message) => {
    const t = setup();
    t.api.token.mockReturnValue(fail(status, code));

    await t.state().join(ROOM);

    expect(t.state()).toMatchObject({ status: 'ended', message });
    expect(t.transport.connect).not.toHaveBeenCalled();
  });

  it('resposta 2xx sem corpo (não deveria acontecer): erro genérico, sem conectar', async () => {
    const t = setup();
    t.api.token.mockReturnValue(ok(null));

    await t.state().join(ROOM);

    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'não deu para entrar na chamada.',
    });
    expect(t.transport.connect).not.toHaveBeenCalled();
  });

  it('microfone negado ao entrar: conecta sem microfone e explica como liberar', async () => {
    const t = setup();
    t.transport.mic = 'denied';

    await t.state().join(ROOM);

    expect(t.state()).toMatchObject({ status: 'connected', microphone: false });
    expect(t.state().notice).toMatch(/microfone bloqueado/);
  });
});

describe('durante a chamada', () => {
  it('40. participantes: eu primeiro, nomes pelos membros, mídia e falando', async () => {
    const t = setup();
    await t.state().join(ROOM);

    t.transport.emit({
      type: 'participants',
      participants: [
        bia({ camera: true, speaking: true }),
        me(),
        { ...bia({ id: 'caio' }), microphone: false, keyless: true },
      ],
    });

    expect(t.state().participants).toEqual([
      {
        id: 'me',
        name: 'Ana',
        self: true,
        microphone: true,
        camera: false,
        screen: false,
        speaking: false,
        keyless: false,
      },
      {
        id: 'bia',
        name: 'Bia',
        self: false,
        microphone: true,
        camera: true,
        screen: false,
        speaking: true,
        keyless: false,
      },
      {
        id: 'caio',
        name: 'Caio',
        self: false,
        microphone: false,
        camera: false,
        screen: false,
        speaking: false,
        keyless: true,
      },
    ]);
  });

  it('41. microfone: alterna e mostra o estado; negado: mensagem com o caminho', async () => {
    const t = setup();
    await joined(t);

    await t.state().toggleMicrophone();
    expect(t.state().microphone).toBe(false);
    expect(t.transport.setMicrophone).toHaveBeenLastCalledWith(false);
    await t.state().toggleMicrophone();
    expect(t.state().microphone).toBe(true);

    t.transport.mic = 'denied';
    await t.state().toggleMicrophone();
    expect(t.state().microphone).toBe(true);
    expect(t.state().notice).toMatch(/microfone bloqueado.*configurações do sistema/);
  });

  it('41. erro técnico no microfone: aviso curto, estado não muda', async () => {
    const t = setup();
    await joined(t);
    t.transport.mic = 'error';

    await t.state().toggleMicrophone();

    expect(t.state().microphone).toBe(true);
    expect(t.state().notice).toBe('não deu para mudar o microfone.');
  });

  it('42. câmera: liga, desliga e trata permissão negada', async () => {
    const t = setup();
    await joined(t);

    await t.state().toggleCamera();
    expect(t.state().camera).toBe(true);
    expect(t.transport.setCamera).toHaveBeenLastCalledWith(true);
    await t.state().toggleCamera();
    expect(t.state().camera).toBe(false);

    t.transport.cam = 'denied';
    await t.state().toggleCamera();
    expect(t.state().camera).toBe(false);
    expect(t.state().notice).toMatch(/câmera bloqueada.*configurações do sistema/);
    t.transport.cam = 'error';
    await t.state().toggleCamera();
    expect(t.state().notice).toBe('não deu para mudar a câmera.');
  });

  it('microfone e câmera fora da chamada: não fazem nada', async () => {
    const t = setup();

    await t.state().toggleMicrophone();
    await t.state().toggleCamera();
    await t.state().toggleScreen();

    expect(t.transport.setMicrophone).not.toHaveBeenCalled();
    expect(t.transport.setCamera).not.toHaveBeenCalled();
    expect(t.transport.startScreen).not.toHaveBeenCalled();
  });

  it('43. tela: inicia e para; cancelar o seletor não é erro', async () => {
    const t = setup();
    await joined(t);

    await t.state().toggleScreen();
    expect(t.state().screen).toBe(true);
    await t.state().toggleScreen();
    expect(t.state().screen).toBe(false);
    expect(t.transport.stopScreen).toHaveBeenCalledOnce();

    t.transport.screen = 'cancelled';
    await t.state().toggleScreen();
    expect(t.state()).toMatchObject({ screen: false, notice: null });
  });

  it('63/65. a tela segue, mas sem o áudio do sistema: avisa o motivo', async () => {
    const t = setup();
    await joined(t);

    t.transport.screen = 'ok-without-system-audio';
    await t.state().toggleScreen();
    expect(t.state()).toMatchObject({ screen: true, notice: 'sem áudio do sistema.' });

    await t.state().toggleScreen();
    t.transport.screen = 'ok-audio-unconfirmed';
    await t.state().toggleScreen();
    expect(t.state()).toMatchObject({
      screen: true,
      notice: 'sem áudio do sistema: não deu para separar a voz da chamada. use fones.',
    });
  });

  it('43. tela negada ou com erro: aviso; parar pelo sistema volta o estado a desligado', async () => {
    const t = setup();
    await joined(t);

    t.transport.screen = 'denied';
    await t.state().toggleScreen();
    expect(t.state().notice).toMatch(/tela bloqueada.*configurações do sistema/);
    t.transport.screen = 'error';
    await t.state().toggleScreen();
    expect(t.state().notice).toBe('não deu para compartilhar a tela.');
    t.transport.screen = 'ok';
    await t.state().toggleScreen();
    expect(t.state().screen).toBe(true);

    t.transport.emit({ type: 'screen-ended' });

    expect(t.state().screen).toBe(false);
  });

  it('43. aparelho sem compartilhamento de tela: avisa e não pede nada', async () => {
    const t = setup({ transport: fakeTransport({ screenSupported: false }) });
    await joined(t);

    await t.state().toggleScreen();

    expect(t.transport.startScreen).not.toHaveBeenCalled();
    expect(t.state()).toMatchObject({
      screenSupported: false,
      notice: 'compartilhar a tela não está disponível neste aparelho.',
    });
  });

  it('44. conexão cai: reconectando...; volta: connected', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'reconnecting' });
    expect(t.state()).toMatchObject({ status: 'reconnecting', message: 'reconectando...' });
    t.transport.emit({ type: 'reconnected' });

    expect(t.state()).toMatchObject({ status: 'connected', message: null });
    vi.advanceTimersByTime(60_000);
    expect(t.state().status).toBe('connected');
  });

  it('44. passou de 30 s reconectando: falha com [entrar de novo]', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'reconnecting' });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(t.state().status).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(1);

    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'a conexão caiu.',
      canRejoin: true,
    });
    expect(t.transport.disconnect).toHaveBeenCalled();
  });

  it('44. um segundo "reconectando" não reinicia o prazo de 30 s', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'reconnecting' });
    await vi.advanceTimersByTimeAsync(20_000);
    t.transport.emit({ type: 'reconnecting' });
    await vi.advanceTimersByTimeAsync(10_000);

    expect(t.state().status).toBe('ended');
  });

  it('44. reconectando duas vezes e depois reconectou: nenhum prazo antigo derruba a chamada', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'reconnecting' });
    await vi.advanceTimersByTimeAsync(10_000);
    t.transport.emit({ type: 'reconnecting' });
    t.transport.emit({ type: 'reconnected' });
    await vi.advanceTimersByTimeAsync(120_000);

    expect(t.state().status).toBe('connected');
  });

  it('45. a mesma pessoa entrou em outro aparelho: este é derrubado', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'disconnected', reason: 'duplicate' });

    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'você entrou em outro aparelho.',
      canRejoin: false,
    });
  });

  it('a conexão acabou de vez: chamada caiu, pode entrar de novo', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'disconnected', reason: 'lost' });

    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'a chamada caiu.',
      canRejoin: true,
    });
  });

  it('46. participante sem chave aparece marcado e a chamada continua', async () => {
    const t = setup();
    await joined(t);

    t.transport.emit({ type: 'participants', participants: [me(), bia({ keyless: true })] });

    expect(t.state().participants[1]).toMatchObject({ id: 'bia', keyless: true });
    expect(t.state().status).toBe('connected');
  });
});

describe('sair e trancar', () => {
  it('47. leave: desconecta, volta ao repouso e zera a chave entregue ao transporte', async () => {
    const t = setup();
    await joined(t);

    await t.state().leave();

    expect(t.transport.disconnect).toHaveBeenCalled();
    expect(t.transport.unsubscribed).toBe(1);
    expect(t.state()).toMatchObject({
      status: 'idle',
      roomId: null,
      participants: [],
      microphone: false,
      camera: false,
      screen: false,
    });
    expect(t.transport.enabledKey?.every((b) => b === 0)).toBe(true);
  });

  it('leave sem chamada: não faz nada', async () => {
    const t = setup();

    await t.state().leave();

    expect(t.transport.disconnect).not.toHaveBeenCalled();
  });

  it('sair no meio de "conectando": desconecta quando o transporte responder e não vira connected', async () => {
    const t = setup();
    let release: () => void = () => undefined;
    t.transport.connectGate = new Promise<void>((r) => {
      release = r;
    });
    const joining = t.state().join(ROOM);
    await vi.advanceTimersByTimeAsync(0);

    const leaving = t.state().leave();
    release();
    await Promise.all([joining, leaving]);

    expect(t.state().status).toBe('idle');
    expect(t.transport.disconnect).toHaveBeenCalled();
    expect(t.transport.setMicrophone).not.toHaveBeenCalled();
  });

  it('sair enquanto o token é pedido: não liga E2EE nem conecta', async () => {
    const t = setup();
    let release: (r: ApiResult<typeof TOKEN>) => void = () => undefined;
    t.api.token.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const joining = t.state().join(ROOM);
    await vi.advanceTimersByTimeAsync(0);

    const leaving = t.state().leave();
    release({ ok: true, data: TOKEN });
    await Promise.all([joining, leaving]);

    expect(t.transport.enableE2ee).not.toHaveBeenCalled();
    expect(t.transport.connect).not.toHaveBeenCalled();
    expect(t.state().status).toBe('idle');
  });

  it('sair enquanto o E2EE é ligado: não conecta', async () => {
    const t = setup();
    let release: (ok: boolean) => void = () => undefined;
    t.transport.enableE2ee.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const joining = t.state().join(ROOM);
    await vi.advanceTimersByTimeAsync(0);

    const leaving = t.state().leave();
    release(true);
    await Promise.all([joining, leaving]);

    expect(t.transport.connect).not.toHaveBeenCalled();
    expect(t.state().status).toBe('idle');
  });

  it('38. lock (cofre trancado ou sair da conta): desconecta, descarta a chave e esquece quem está em chamada', async () => {
    const t = setup();
    t.api.active.mockResolvedValue({
      ok: true,
      data: { calls: [{ roomId: OTHER, participants: ['bia'] }] },
    });
    await t.state().loadActive();
    await joined(t);

    t.state().lock();
    await vi.advanceTimersByTimeAsync(0);

    expect(t.transport.disconnect).toHaveBeenCalled();
    expect(t.state()).toMatchObject({ status: 'idle', roomId: null, active: {}, participants: [] });
    expect(t.transport.enabledKey?.every((b) => b === 0)).toBe(true);
  });

  it('lock sem chamada: só limpa a lista de quem está em chamada', async () => {
    const t = setup();
    t.api.active.mockResolvedValue({
      ok: true,
      data: { calls: [{ roomId: OTHER, participants: ['bia'] }] },
    });
    await t.state().loadActive();

    t.state().lock();

    expect(t.state().active).toEqual({});
    expect(t.transport.disconnect).not.toHaveBeenCalled();
  });
});

describe('eventos do servidor', () => {
  const ended = (reason: 'key_rotated' | 'room_deleted', roomId = ROOM): ServerWsEvent => ({
    type: 'call.ended',
    roomId,
    reason,
  });

  it('39. key_rotated: desconecta e mostra a mensagem com [entrar de novo]', async () => {
    const t = setup();
    await joined(t);

    t.state().handleEvent(ended('key_rotated'));
    await vi.advanceTimersByTimeAsync(0);

    expect(t.transport.disconnect).toHaveBeenCalled();
    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'a chave da sala mudou. entre de novo.',
      canRejoin: true,
    });
  });

  it('fechar a tela da chamada que acabou volta ao repouso (a conversa reaparece)', async () => {
    const t = setup();
    await joined(t);
    t.state().handleEvent(ended('key_rotated'));
    await vi.advanceTimersByTimeAsync(0);

    t.state().dismiss();

    expect(t.state()).toMatchObject({
      status: 'idle',
      roomId: null,
      message: null,
      canRejoin: false,
    });
  });

  it('fechar sem a chamada ter acabado não faz nada (quem está em chamada usa [sair])', async () => {
    const t = setup();
    await joined(t);

    t.state().dismiss();

    expect(t.state().status).toBe('connected');
    expect(t.state().roomId).toBe(ROOM);
  });

  it('39. room_deleted: "o grupo foi excluído." sem entrar de novo', async () => {
    const t = setup();
    await joined(t);

    t.state().handleEvent(ended('room_deleted'));
    await vi.advanceTimersByTimeAsync(0);

    expect(t.state()).toMatchObject({
      status: 'ended',
      message: 'o grupo foi excluído.',
      canRejoin: false,
    });
  });

  it('call.ended de outra sala não mexe na minha chamada, mas tira a outra da lista', async () => {
    const t = setup();
    t.state().handleEvent({ type: 'call.updated', roomId: OTHER, participants: ['bia'] });
    await joined(t);

    t.state().handleEvent(ended('key_rotated', OTHER));

    expect(t.state().status).toBe('connected');
    expect(t.state().active[OTHER]).toBeUndefined();
  });

  it('call.ended sem estar em chamada: só limpa a lista', () => {
    const t = setup();
    t.state().handleEvent({ type: 'call.updated', roomId: ROOM, participants: ['bia'] });

    t.state().handleEvent(ended('room_deleted'));

    expect(t.state()).toMatchObject({ status: 'idle', active: {} });
  });

  it('48. loadActive e call.updated: guarda quem está em cada sala; vazio some', async () => {
    const t = setup();
    t.api.active.mockResolvedValue({
      ok: true,
      data: { calls: [{ roomId: ROOM, participants: ['bia', 'caio'] }] },
    });

    await t.state().loadActive();
    expect(t.state().active).toEqual({ [ROOM]: ['bia', 'caio'] });
    t.state().handleEvent({ type: 'call.updated', roomId: OTHER, participants: ['caio'] });
    expect(t.state().active[OTHER]).toEqual(['caio']);
    t.state().handleEvent({ type: 'call.updated', roomId: ROOM, participants: [] });

    expect(t.state().active).toEqual({ [OTHER]: ['caio'] });
  });

  it('48. loadActive com falha de rede: mantém o que tinha', async () => {
    const t = setup();
    t.state().handleEvent({ type: 'call.updated', roomId: ROOM, participants: ['bia'] });
    t.api.active.mockReturnValue(fail(null));

    await t.state().loadActive();

    expect(t.state().active).toEqual({ [ROOM]: ['bia'] });
  });

  it('eventos que não são de chamada são ignorados', () => {
    const t = setup();

    t.state().handleEvent({ type: 'pong' });

    expect(t.state().status).toBe('idle');
  });
});

describe('51. nada vai para disco nem fica no estado', () => {
  it('o token e a chave não aparecem no estado; só a chave zerada passou pelo transporte', async () => {
    const t = setup();
    await joined(t);

    const dump = JSON.stringify(t.state());

    expect(dump).not.toContain(TOKEN.token);
    expect(dump).not.toContain('"7,7,7');
    expect(t.transport.enabledKey?.every((b) => b === 0)).toBe(true);
  });
});

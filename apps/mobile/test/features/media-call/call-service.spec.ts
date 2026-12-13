import type { CallStatus } from '@myrooms/client-core';
import { describe, expect, it, vi } from 'vitest';
import {
  bindCallService,
  type CallServicePort,
} from '../../../src/features/media-call/call-service';

/** Spec `chamadas.md`, item 72: no Android, o serviço em primeiro plano vive enquanto a chamada vive. */
function setup(initial: CallStatus = 'idle') {
  let status = initial;
  let media = { microphone: true, camera: false };
  let notify: (() => void) | null = null;
  let leaveAction: (() => void) | null = null;
  const service = {
    start: vi.fn((_media: { microphone: boolean; camera: boolean }) => Promise.resolve()),
    stop: vi.fn(() => Promise.resolve()),
    onLeave: vi.fn((cb: () => void) => {
      leaveAction = cb;
      return () => {
        leaveAction = null;
      };
    }),
  } satisfies CallServicePort;
  const leave = vi.fn(() => Promise.resolve());
  const store = {
    getState: () => ({ status, leave, ...media }),
    subscribe: (cb: () => void) => {
      notify = cb;
      return () => {
        notify = null;
      };
    },
  };
  const unbind = bindCallService(store, service);
  const go = (next: CallStatus) => {
    status = next;
    notify?.();
  };
  const setMedia = (next: { microphone: boolean; camera: boolean }) => {
    media = next;
    notify?.();
  };
  return {
    service,
    leave,
    go,
    setMedia,
    unbind,
    pressLeave: () => leaveAction?.(),
    isBound: () => notify !== null,
  };
}

describe('bindCallService', () => {
  it('72. entrar na chamada liga o serviço (uma vez só, mesmo com mudanças de estado)', () => {
    const t = setup();

    t.go('connecting');
    t.go('connected');
    t.go('reconnecting');
    t.go('connected');

    expect(t.service.start).toHaveBeenCalledOnce();
    expect(t.service.stop).not.toHaveBeenCalled();
  });

  it('72. só fica de pé com microfone ou câmera ligados; muda o tipo quando um deles muda', () => {
    const t = setup();
    t.go('connected');
    expect(t.service.start).toHaveBeenLastCalledWith({ microphone: true, camera: false });

    t.setMedia({ microphone: true, camera: true });
    expect(t.service.start).toHaveBeenLastCalledWith({ microphone: true, camera: true });
    expect(t.service.start).toHaveBeenCalledTimes(2);

    t.setMedia({ microphone: false, camera: false });
    expect(t.service.stop).toHaveBeenCalledOnce();

    t.setMedia({ microphone: false, camera: true });
    expect(t.service.start).toHaveBeenLastCalledWith({ microphone: false, camera: true });
  });

  it('72. sair, encerrar ou voltar ao repouso para o serviço (uma vez só)', () => {
    const t = setup();
    t.go('connected');

    t.go('ended');
    t.go('idle');

    expect(t.service.stop).toHaveBeenCalledOnce();
  });

  it('já nasce em chamada: liga o serviço na hora', () => {
    const t = setup('connected');

    expect(t.service.start).toHaveBeenCalledOnce();
  });

  it('em repouso desde o início: nada acontece', () => {
    const t = setup();

    t.go('ended');
    t.go('idle');

    expect(t.service.start).not.toHaveBeenCalled();
    expect(t.service.stop).not.toHaveBeenCalled();
  });

  it('72. o `[sair]` da notificação sai da chamada', () => {
    const t = setup();
    t.go('connected');

    t.pressLeave();

    expect(t.leave).toHaveBeenCalledOnce();
  });

  it('uma falha ao ligar ou parar o serviço é tratada: nunca derruba a chamada', () => {
    const t = setup();
    const failedStart = Promise.reject(new Error('sem permissão'));
    const failedStop = Promise.reject(new Error('já parou'));
    const startHandled = vi.spyOn(failedStart, 'catch');
    const stopHandled = vi.spyOn(failedStop, 'catch');
    t.service.start.mockReturnValueOnce(failedStart);
    t.service.stop.mockReturnValueOnce(failedStop);

    t.go('connected');
    t.go('ended');

    expect(startHandled).toHaveBeenCalledOnce();
    expect(stopHandled).toHaveBeenCalledOnce();
    expect(t.leave).not.toHaveBeenCalled();
  });

  it('falha ao parar o serviço ao desligar a ligação também é tratada', () => {
    const t = setup('connected');
    const failedStop = Promise.reject(new Error('já parou'));
    const handled = vi.spyOn(failedStop, 'catch');
    t.service.stop.mockReturnValueOnce(failedStop);

    t.unbind();

    expect(handled).toHaveBeenCalledOnce();
  });

  it('desligar a ligação para o serviço e solta as escutas', () => {
    const t = setup('connected');

    t.unbind();

    expect(t.service.stop).toHaveBeenCalledOnce();
    expect(t.isBound()).toBe(false);
    t.pressLeave();
    expect(t.leave).not.toHaveBeenCalled();
  });
});

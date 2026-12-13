import type { ServerWsEvent } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createCallEnder } from '../../../src/features/calls/call-ender';

/** Spec `chamadas.md`, itens 24 a 28 (a parte de tentativas e log; o fluxo real está no `.int.spec`). */
function setup(opts: { participants?: string[]; failures?: number } = {}) {
  const sent: [string, ServerWsEvent][] = [];
  let failures = opts.failures ?? 0;
  const endRoom = vi.fn(() => {
    if (failures > 0) {
      failures--;
      return Promise.reject(new Error('livekit fora'));
    }
    return Promise.resolve();
  });
  const clear = vi.fn(() => Promise.resolve());
  const error = vi.fn();
  const ender = createCallEnder({
    state: { participants: () => Promise.resolve(opts.participants ?? ['u1']), clear },
    livekit: { endRoom },
    notify: (userId, event) => sent.push([userId, event]),
    logger: { error },
    retryDelayMs: 0,
  });
  return { ender, endRoom, clear, error, sent };
}

describe('createCallEnder', () => {
  it('28. sem chamada ativa: não chama o LiveKit nem avisa ninguém', async () => {
    const { ender, endRoom, clear, sent } = setup({ participants: [] });

    await ender('r1', ['u1', 'u2'], 'key_rotated');

    expect(endRoom).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('24. com chamada: encerra a sala, limpa o estado e avisa cada membro uma vez', async () => {
    const { ender, endRoom, clear, sent } = setup();

    await ender('r1', ['u1', 'u2'], 'room_deleted');

    expect(endRoom).toHaveBeenCalledExactlyOnceWith('r1');
    expect(clear).toHaveBeenCalledExactlyOnceWith('r1');
    expect(sent).toEqual([
      ['u1', { type: 'call.ended', roomId: 'r1', reason: 'room_deleted' }],
      ['u2', { type: 'call.ended', roomId: 'r1', reason: 'room_deleted' }],
    ]);
  });

  it('27. falha duas vezes e a terceira passa: 3 tentativas, sem erro no log', async () => {
    const { ender, endRoom, error, sent } = setup({ failures: 2 });

    await ender('r1', ['u1'], 'key_rotated');

    expect(endRoom).toHaveBeenCalledTimes(3);
    expect(error).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });

  it('27. falha sempre: 3 tentativas, erro no log, não lança e ainda avisa os membros', async () => {
    const { ender, endRoom, error, clear, sent } = setup({ failures: 99 });

    await expect(ender('r1', ['u1'], 'key_rotated')).resolves.toBeUndefined();

    expect(endRoom).toHaveBeenCalledTimes(3);
    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0]?.[0]).toMatchObject({ roomId: 'r1' });
    expect(clear).toHaveBeenCalledOnce();
    expect(sent).toHaveLength(1);
  });
});

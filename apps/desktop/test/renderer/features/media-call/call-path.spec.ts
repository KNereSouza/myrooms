import { describe, expect, it } from 'vitest';
import {
  callPath,
  callScreenRedirect,
  roomPath,
} from '../../../../renderer/src/features/media-call/call-path';

describe('rotas da chamada (spec chamadas.md, itens 83 e 84)', () => {
  it('a chamada tem rota própria e a conversa a dela', () => {
    expect(callPath('r1')).toBe('/chamada/r1');
    expect(roomPath('r1')).toBe('/salas/r1');
  });

  it.each([
    ['connecting', 'r1'],
    ['connected', 'r1'],
    ['reconnecting', 'r1'],
    ['ended', 'r1'],
  ] as const)('%s nesta sala: fica na tela da chamada', (status, roomId) => {
    expect(callScreenRedirect({ status, roomId }, 'r1')).toBeNull();
  });

  it('sem chamada, ou em chamada de outra sala: volta para a conversa', () => {
    expect(callScreenRedirect({ status: 'idle', roomId: null }, 'r1')).toBe('/salas/r1');
    expect(callScreenRedirect({ status: 'connected', roomId: 'r2' }, 'r1')).toBe('/salas/r1');
  });
});

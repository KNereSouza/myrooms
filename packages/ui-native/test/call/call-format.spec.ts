import { describe, expect, it } from 'vitest';
import {
  callControls,
  controlHint,
  controlLabel,
  splitFeatured,
  TOUCH_TARGET,
} from '../../src/call/call-format';

/** Spec `chamadas.md`, itens 53 e 57: grade do celular e controles da chamada. */
describe('splitFeatured', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('a tela compartilhada sobe para o destaque; o resto fica na grade', () => {
    expect(splitFeatured(list, 'b')).toEqual({
      featured: { id: 'b' },
      rest: [{ id: 'a' }, { id: 'c' }],
    });
  });

  it('sem destaque (ou id desconhecido): tudo fica na grade', () => {
    expect(splitFeatured(list, undefined)).toEqual({ featured: null, rest: list });
    expect(splitFeatured(list, 'zzz')).toEqual({ featured: null, rest: list });
  });
});

describe('callControls (57)', () => {
  it('57. conectada: microfone, câmera, tela e sair', () => {
    expect(callControls({ status: 'connected', screenSupported: true })).toEqual([
      'microphone',
      'camera',
      'screen',
      'leave',
    ]);
  });

  it('57. no iOS (sem compartilhar tela) `[tela]` não aparece', () => {
    expect(callControls({ status: 'connected', screenSupported: false })).toEqual([
      'microphone',
      'camera',
      'leave',
    ]);
  });

  it('conectando: só sair; reconectando: os mesmos controles (desligados pela tela)', () => {
    expect(callControls({ status: 'connecting', screenSupported: true })).toEqual(['leave']);
    expect(callControls({ status: 'reconnecting', screenSupported: true })).toEqual([
      'microphone',
      'camera',
      'screen',
      'leave',
    ]);
  });

  it('chamada encerrada: nenhum controle (só o entrar de novo, que a tela decide)', () => {
    expect(callControls({ status: 'ended', screenSupported: true })).toEqual([]);
  });

  it('57. alvo de toque de 44 pt', () => {
    expect(TOUCH_TARGET).toBe(44);
  });
});

describe('controlLabel e controlHint (item 81: ícones com nome acessível)', () => {
  it('o nome é o substantivo; a dica é o verbo conforme o estado', () => {
    expect(controlLabel('microphone')).toBe('microfone');
    expect(controlLabel('camera')).toBe('câmera');
    expect(controlLabel('screen')).toBe('compartilhar a tela');
    expect(controlLabel('leave')).toBe('sair da chamada');
    expect(controlHint('microphone', true)).toBe('desligar o microfone');
    expect(controlHint('microphone', false)).toBe('ligar o microfone');
    expect(controlHint('camera', true)).toBe('desligar a câmera');
    expect(controlHint('camera', false)).toBe('ligar a câmera');
    expect(controlHint('screen', true)).toBe('parar de compartilhar a tela');
    expect(controlHint('screen', false)).toBe('compartilhar a tela');
    expect(controlHint('leave', false)).toBe('sair da chamada');
  });
});

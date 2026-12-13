import { describe, expect, it } from 'vitest';
import { callControls, gridColumns, gridRows, splitFeatured, TOUCH_TARGET } from './call-format';

/** Spec `chamadas.md`, itens 53 e 57: grade do celular e controles da chamada. */
describe('gridColumns (celular: no máximo 2 colunas)', () => {
  it.each([
    [0, 1],
    [1, 1],
    [2, 2],
    [4, 2],
    [5, 2],
    [12, 2],
  ])('%s pessoa(s) → %s coluna(s)', (count, columns) => {
    expect(gridColumns(count)).toBe(columns);
  });
});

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

describe('gridRows (tela de chamada: a grade enche a altura em linhas iguais)', () => {
  it('1 coluna: uma linha por pessoa', () => {
    expect(gridRows(['a', 'b', 'c'], 1)).toEqual([['a'], ['b'], ['c']]);
  });

  it('2 colunas: pares; a última linha pode ter um só', () => {
    expect(gridRows(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
  });

  it('ninguém: nenhuma linha', () => {
    expect(gridRows([], 2)).toEqual([]);
  });
});

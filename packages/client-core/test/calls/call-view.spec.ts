import { describe, expect, it } from 'vitest';
import type { CallParticipantRow } from '../../src/calls/call-store';
import {
  activeLabel,
  callTiles,
  fitSquares,
  needsSystemSettings,
  participantStatus,
} from '../../src/calls/call-view';

const row = (over: object = {}) => ({
  id: 'bia',
  name: 'Bia',
  self: false,
  microphone: true,
  camera: false,
  screen: false,
  speaking: false,
  keyless: false,
  ...over,
});

/** Spec `chamadas.md`, itens 40, 46 e 48: o estado sempre em texto, nunca só por cor ou ícone. */
describe('participantStatus', () => {
  it('40. microfone e câmera, ligado ou desligado', () => {
    expect(participantStatus(row())).toBe('microfone ligado · câmera desligada');
    expect(participantStatus(row({ microphone: false, camera: true }))).toBe(
      'microfone desligado · câmera ligada',
    );
  });

  it('40. tela e falando entram só quando valem', () => {
    expect(participantStatus(row({ screen: true, speaking: true }))).toBe(
      'microfone ligado · câmera desligada · compartilhando a tela · falando',
    );
  });

  it('46. sem chave: só "sem chave", sem imagem nem som', () => {
    expect(participantStatus(row({ keyless: true, speaking: true, camera: true }))).toBe(
      'sem chave',
    );
  });
});

describe('needsSystemSettings (item 70)', () => {
  it.each([
    'microfone bloqueado. libere o acesso nas configurações do sistema e tente de novo.',
    'câmera bloqueada. libere o acesso nas configurações do sistema e tente de novo.',
    'tela bloqueada. libere o acesso nas configurações do sistema e tente de novo.',
  ])('aviso de permissão negada oferece os ajustes: %s', (notice) => {
    expect(needsSystemSettings(notice)).toBe(true);
  });

  it('outros avisos e ausência de aviso não oferecem', () => {
    expect(needsSystemSettings('não deu para mudar o microfone.')).toBe(false);
    expect(needsSystemSettings(null)).toBe(false);
  });
});

describe('activeLabel', () => {
  const names: Record<string, string> = { bia: 'Bia', caio: 'Caio' };
  const nameOf = (id: string) => names[id] ?? 'alguém';

  it('48. "em chamada · Bia, Caio"', () => {
    expect(activeLabel(['bia', 'caio'], nameOf)).toBe('em chamada · Bia, Caio');
  });

  it('48. sem ninguém (ou sem registro): nada para mostrar', () => {
    expect(activeLabel([], nameOf)).toBeNull();
    expect(activeLabel(undefined, nameOf)).toBeNull();
  });
});

const person = (over: Partial<CallParticipantRow> & { id: string }): CallParticipantRow => ({
  name: over.id.toUpperCase(),
  self: false,
  microphone: true,
  camera: false,
  screen: false,
  speaking: false,
  keyless: false,
  ...over,
});

/** Spec `chamadas.md`, itens 40, 46 e 53: quem aparece em quadros, e a tela compartilhada à parte. */
describe('callTiles', () => {
  it('um quadro por pessoa, na ordem recebida, sem destaque', () => {
    const { tiles, featuredKey } = callTiles([
      person({ id: 'a', self: true }),
      person({ id: 'b' }),
    ]);

    expect(tiles.map((t) => t.key)).toEqual(['a', 'b']);
    expect(featuredKey).toBeUndefined();
    expect(tiles[0]).toMatchObject({
      participantId: 'a',
      source: 'camera',
      name: 'A',
      self: true,
      hasVideo: false,
      statusText: 'microfone ligado · câmera desligada',
    });
  });

  it('com câmera ligada o quadro tem vídeo', () => {
    const { tiles } = callTiles([person({ id: 'a', camera: true })]);

    expect(tiles[0]?.hasVideo).toBe(true);
  });

  it('quem compartilha a tela ganha um quadro só da tela (e o da câmera continua), em destaque', () => {
    const { tiles, featuredKey } = callTiles([
      person({ id: 'a' }),
      person({ id: 'b', screen: true, camera: true }),
    ]);

    expect(tiles.map((t) => t.key)).toEqual(['b:screen', 'a', 'b']);
    expect(featuredKey).toBe('b:screen');
    expect(tiles[0]).toMatchObject({
      participantId: 'b',
      source: 'screen',
      name: 'B · tela',
      hasVideo: true,
      speaking: false,
      keyless: false,
      statusText: 'compartilhando a tela',
    });
    expect(tiles[2]?.hasVideo).toBe(true);
  });

  it('duas telas: a primeira é o destaque e as duas ficam no começo', () => {
    const { tiles, featuredKey } = callTiles([
      person({ id: 'a', screen: true }),
      person({ id: 'b', screen: true }),
    ]);

    expect(tiles.map((t) => t.key)).toEqual(['a:screen', 'b:screen', 'a', 'b']);
    expect(featuredKey).toBe('a:screen');
  });

  it('46. sem chave: o quadro mostra só o texto e não há quadro de tela dele', () => {
    const { tiles, featuredKey } = callTiles([
      person({ id: 'a', keyless: true, screen: true, camera: true }),
    ]);

    expect(tiles.map((t) => t.key)).toEqual(['a']);
    expect(tiles[0]).toMatchObject({ keyless: true, hasVideo: false, statusText: 'sem chave' });
    expect(featuredKey).toBeUndefined();
  });

  it('o quadro de câmera de quem fala fica marcado como falando', () => {
    const { tiles } = callTiles([person({ id: 'a', speaking: true })]);

    expect(tiles[0]?.speaking).toBe(true);
  });
});

describe('fitSquares (item 77: um quadrado 1:1 por pessoa)', () => {
  it('ninguém: lado 0 e nenhuma coluna', () => {
    expect(fitSquares(0, 800, 600, 12)).toEqual({ side: 0, columns: 0 });
  });

  it('uma pessoa: o maior quadrado que cabe (limitado pelo menor lado da área)', () => {
    expect(fitSquares(1, 800, 600, 12)).toEqual({ side: 600, columns: 1 });
    expect(fitSquares(1, 300, 900, 12)).toEqual({ side: 300, columns: 1 });
  });

  it('duas pessoas: lado a lado em janela larga, uma sobre a outra em janela alta', () => {
    expect(fitSquares(2, 1000, 400, 10)).toEqual({ side: 400, columns: 2 });
    expect(fitSquares(2, 400, 1000, 10)).toEqual({ side: 400, columns: 1 });
  });

  it('desconta o espaço entre os quadrados e arredonda para baixo', () => {
    expect(fitSquares(3, 101, 101, 0)).toEqual({ side: 50, columns: 2 });
    expect(fitSquares(4, 1000, 1000, 10)).toEqual({ side: 495, columns: 2 });
  });

  it('empate de lado: fica com menos colunas', () => {
    expect(fitSquares(2, 1000, 1000, 0)).toEqual({ side: 500, columns: 1 });
  });

  it('muitas pessoas: nunca passa da área nem da quantidade', () => {
    for (const count of [3, 5, 7, 12, 30]) {
      const { side, columns } = fitSquares(count, 900, 500, 8);
      const rows = Math.ceil(count / columns);
      expect(columns * side + (columns - 1) * 8).toBeLessThanOrEqual(900);
      expect(rows * side + (rows - 1) * 8).toBeLessThanOrEqual(500);
      expect(side).toBeGreaterThan(0);
    }
  });

  it('área sem espaço: lado 0, nunca negativo', () => {
    expect(fitSquares(3, 5, 5, 12).side).toBe(0);
    expect(fitSquares(3, -10, 100, 12).side).toBe(0);
  });
});

describe('callTiles: mudo (item 79)', () => {
  it('quadro de pessoa sem microfone vem mudo; o quadro da tela, nunca', () => {
    const { tiles } = callTiles([
      person({ id: 'bia', microphone: false, screen: true }),
      person({ id: 'caio', microphone: true }),
    ]);
    expect(tiles.map((t) => [t.key, t.muted])).toEqual([
      ['bia:screen', false],
      ['bia', true],
      ['caio', false],
    ]);
  });
});

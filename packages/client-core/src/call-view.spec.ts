import { describe, expect, it } from 'vitest';
import type { CallParticipantRow } from './call-store';
import { activeLabel, callTiles, needsSystemSettings, participantStatus } from './call-view';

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

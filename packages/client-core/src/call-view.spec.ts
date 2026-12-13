import { describe, expect, it } from 'vitest';
import { activeLabel, needsSystemSettings, participantStatus } from './call-view';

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

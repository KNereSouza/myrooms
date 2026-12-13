import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutoAway } from '../../src/account/preferences';
import { createIdlePresence } from '../../src/friends/idle-presence';

const MIN = 60_000;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(opts: { minutes?: AutoAway; choice?: 'online' | 'away' } = {}) {
  let choice: 'online' | 'away' = opts.choice ?? 'online';
  const applied: string[] = [];
  const idle = createIdlePresence({
    minutes: opts.minutes ?? 10,
    choice: () => choice,
    apply: (status) => applied.push(status),
  });
  return {
    idle,
    applied,
    chooseManually(next: 'online' | 'away') {
      choice = next;
      idle.choiceChanged();
    },
  };
}

describe('createIdlePresence', () => {
  it('43. sem atividade por N minutos, vai a away; ao voltar a atividade, volta a online', () => {
    const { idle, applied } = setup();
    idle.start();

    vi.advanceTimersByTime(10 * MIN - 1);
    expect(applied).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(applied).toEqual(['away']);

    idle.activity();
    expect(applied).toEqual(['away', 'online']);
  });

  it('43b. atividade antes do prazo reinicia a contagem', () => {
    const { idle, applied } = setup();
    idle.start();

    vi.advanceTimersByTime(9 * MIN);
    idle.activity();
    vi.advanceTimersByTime(9 * MIN);
    expect(applied).toEqual([]);

    vi.advanceTimersByTime(1 * MIN);
    expect(applied).toEqual(['away']);
  });

  it('43c. várias atividades seguidas depois de away só restauram uma vez', () => {
    const { idle, applied } = setup();
    idle.start();
    vi.advanceTimersByTime(10 * MIN);

    idle.activity();
    idle.activity();
    idle.activity();

    expect(applied).toEqual(['away', 'online']);
  });

  it('44. escolha manual "ausente": nunca muda, nem com tempo nem com atividade', () => {
    const { idle, applied } = setup({ choice: 'away' });
    idle.start();

    vi.advanceTimersByTime(60 * MIN);
    idle.activity();

    expect(applied).toEqual([]);
  });

  it('44b. o usuário volta a online à mão enquanto estava ausente automático: sem restaurar de novo', () => {
    const { idle, applied, chooseManually } = setup();
    idle.start();
    vi.advanceTimersByTime(10 * MIN);
    expect(applied).toEqual(['away']);

    chooseManually('online');
    idle.activity();

    expect(applied).toEqual(['away']);
  });

  it('44c. o usuário escolhe ausente à mão durante o ausente automático: a atividade não o tira de lá', () => {
    const { idle, applied, chooseManually } = setup();
    idle.start();
    vi.advanceTimersByTime(10 * MIN);

    chooseManually('away');
    idle.activity();

    expect(applied).toEqual(['away']);
  });

  it('45. desligado: nada acontece, por mais que passe o tempo', () => {
    const { idle, applied } = setup({ minutes: 'desligado' });
    idle.start();

    vi.advanceTimersByTime(24 * 60 * MIN);
    idle.activity();

    expect(applied).toEqual([]);
  });

  it('mudar o prazo vale a partir da próxima atividade e "desligar" cancela o que estava correndo', () => {
    const { idle, applied } = setup({ minutes: 30 });
    idle.start();
    vi.advanceTimersByTime(5 * MIN);

    idle.setMinutes(5);
    vi.advanceTimersByTime(5 * MIN);
    expect(applied).toEqual(['away']);

    idle.setMinutes('desligado');
    idle.activity();
    vi.advanceTimersByTime(60 * MIN);
    expect(applied).toEqual(['away', 'online']);
  });

  it('stop cancela o relógio', () => {
    const { idle, applied } = setup();
    idle.start();

    idle.stop();
    vi.advanceTimersByTime(60 * MIN);

    expect(applied).toEqual([]);
  });

  it('start duas vezes não cria dois relógios', () => {
    const { idle, applied } = setup();
    idle.start();
    idle.start();

    vi.advanceTimersByTime(10 * MIN);

    expect(applied).toEqual(['away']);
  });

  it('defensivo: se a escolha virou ausente sem avisar `choiceChanged`, a atividade não a sobrescreve', () => {
    let choice: 'online' | 'away' = 'online';
    const applied: string[] = [];
    const idle = createIdlePresence({
      minutes: 10,
      choice: () => choice,
      apply: (status) => applied.push(status),
    });
    idle.start();
    vi.advanceTimersByTime(10 * MIN);
    choice = 'away';

    idle.activity();

    expect(applied).toEqual(['away']);
  });
});

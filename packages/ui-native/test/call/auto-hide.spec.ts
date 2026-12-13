import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutoHide } from '../../src/call/auto-hide';

/** Spec `chamadas.md`, item 87: os controles da tela cheia só aparecem com um toque e somem sozinhos. */
describe('createAutoHide', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('começa escondido, sem avisar ninguém', () => {
    const onChange = vi.fn();
    const hide = createAutoHide(3000, onChange);

    expect(hide.visible()).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('um toque mostra e, passado o tempo sem toque, esconde', () => {
    const onChange = vi.fn();
    const hide = createAutoHide(3000, onChange);

    hide.poke();
    expect(hide.visible()).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(true);

    vi.advanceTimersByTime(2999);
    expect(hide.visible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hide.visible()).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('cada toque reinicia a contagem e só avisa a mudança uma vez', () => {
    const onChange = vi.fn();
    const hide = createAutoHide(3000, onChange);

    hide.poke();
    vi.advanceTimersByTime(2000);
    hide.poke();
    vi.advanceTimersByTime(2000);

    expect(hide.visible()).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(hide.visible()).toBe(false);
  });

  it('esconder na hora cancela a contagem', () => {
    const onChange = vi.fn();
    const hide = createAutoHide(3000, onChange);

    hide.poke();
    hide.hide();

    expect(hide.visible()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('esconder o que já está escondido não avisa', () => {
    const onChange = vi.fn();
    createAutoHide(3000, onChange).hide();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('dispose cancela o tempo pendente', () => {
    const onChange = vi.fn();
    const hide = createAutoHide(3000, onChange);

    hide.poke();
    hide.dispose();
    vi.advanceTimersByTime(5000);

    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

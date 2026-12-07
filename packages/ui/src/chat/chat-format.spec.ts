import { describe, expect, it } from 'vitest';
import {
  charCount,
  composerState,
  isSendKey,
  MESSAGE_LIMIT,
  messageTime,
  unreadLabel,
} from './chat-format';

describe('unreadLabel (linha 75)', () => {
  it.each([
    [0, null],
    [1, '1'],
    [3, '3'],
    [98, '98'],
    [99, '99+'],
    [250, '99+'],
  ])('%s → %s', (count, label) => {
    expect(unreadLabel(count)).toBe(label);
  });
});

describe('messageTime', () => {
  it('hora e minuto locais, com dois dígitos', () => {
    expect(messageTime(new Date(2026, 11, 6, 9, 5).toISOString())).toBe('09:05');
    expect(messageTime(new Date(2026, 11, 6, 23, 59).toISOString())).toBe('23:59');
  });
  it('data inválida: traço', () => {
    expect(messageTime('não é data')).toBe('--:--');
  });
});

describe('charCount', () => {
  it('conta caracteres (pontos de código), não unidades UTF-16', () => {
    expect(charCount('abc')).toBe(3);
    expect(charCount('😀😀')).toBe(2);
    expect(charCount('')).toBe(0);
  });
});

describe('composerState (linha 77)', () => {
  it('em branco não envia', () => {
    expect(composerState('   \n ')).toMatchObject({ blank: true, canSend: false });
  });
  it('texto normal envia', () => {
    expect(composerState('oi')).toEqual({ count: 2, over: false, blank: false, canSend: true });
  });
  it('4.000 caracteres envia; 4.001 não, e marca o excesso', () => {
    expect(composerState('a'.repeat(MESSAGE_LIMIT)).canSend).toBe(true);
    expect(composerState('a'.repeat(MESSAGE_LIMIT + 1))).toMatchObject({
      over: true,
      canSend: false,
    });
  });
  it('o limite é configurável', () => {
    expect(composerState('abcd', 3)).toMatchObject({ over: true, canSend: false });
  });
});

describe('isSendKey (Enter envia, Shift+Enter quebra linha)', () => {
  it('Enter puro envia', () => {
    expect(isSendKey({ key: 'Enter', shiftKey: false, isComposing: false })).toBe(true);
  });
  it('Shift+Enter, outras teclas e composição (IME) não enviam', () => {
    expect(isSendKey({ key: 'Enter', shiftKey: true, isComposing: false })).toBe(false);
    expect(isSendKey({ key: 'a', shiftKey: false, isComposing: false })).toBe(false);
    expect(isSendKey({ key: 'Enter', shiftKey: false, isComposing: true })).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { charCount, composerState, MESSAGE_LIMIT, messageTime, unreadLabel } from './chat-format';

describe('unreadLabel (linha 75)', () => {
  it.each([
    [0, null],
    [1, '1'],
    [98, '98'],
    [99, '99+'],
    [250, '99+'],
  ])('%s → %s', (count, label) => {
    expect(unreadLabel(count)).toBe(label);
  });
});

describe('messageTime', () => {
  it('hora e minuto locais com dois dígitos; data inválida vira traço', () => {
    expect(messageTime(new Date(2026, 11, 6, 9, 5).toISOString())).toBe('09:05');
    expect(messageTime('não é data')).toBe('--:--');
  });
});

describe('charCount e composerState (linha 77)', () => {
  it('conta caracteres, não unidades UTF-16', () => {
    expect(charCount('😀😀')).toBe(2);
  });
  it('em branco não envia; 4.000 envia; 4.001 não', () => {
    expect(composerState('  \n').canSend).toBe(false);
    expect(composerState('a'.repeat(MESSAGE_LIMIT)).canSend).toBe(true);
    expect(composerState('a'.repeat(MESSAGE_LIMIT + 1))).toMatchObject({
      over: true,
      canSend: false,
    });
    expect(composerState('abcd', 3).over).toBe(true);
  });
});

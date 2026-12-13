import { describe, expect, it } from 'vitest';
import {
  attachmentIssue,
  charCount,
  composerState,
  fileSizeLabel,
  isSendKey,
  MAX_FILE_BYTES,
  MESSAGE_LIMIT,
  messageTime,
  sectionTitle,
  splitRooms,
  unreadLabel,
  unreadMark,
} from '../../src/chat/chat-format';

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
  it('com arquivo escolhido, o texto (a legenda) pode ficar em branco', () => {
    expect(composerState('  ', MESSAGE_LIMIT, true)).toMatchObject({ blank: true, canSend: true });
    expect(composerState('', MESSAGE_LIMIT, true).canSend).toBe(true);
  });
  it('com arquivo, a legenda acima do limite ainda bloqueia', () => {
    expect(composerState('abcd', 3, true)).toMatchObject({ over: true, canSend: false });
  });
});

describe('fileSizeLabel (spec anexos, linha 46)', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [1536, '1,5 KB'],
    [Math.round(2.34 * 1024 * 1024), '2,3 MB'],
    [100 * 1024 * 1024, '100 MB'],
    [1024 ** 3, '1 GB'],
  ])('%i bytes → %s', (bytes, label) => {
    expect(fileSizeLabel(bytes)).toBe(label);
  });
});

describe('attachmentIssue (spec anexos, linha 45)', () => {
  it('100 MiB é o limite padrão e vale no valor exato', () => {
    expect(MAX_FILE_BYTES).toBe(100 * 1024 * 1024);
    expect(attachmentIssue({ size: MAX_FILE_BYTES })).toBeNull();
    expect(attachmentIssue({ size: MAX_FILE_BYTES + 1 })).toBe(
      'arquivo grande demais (máx. 100 MB).',
    );
  });
  it('o limite é configurável e o texto o acompanha', () => {
    expect(attachmentIssue({ size: 3 * 1024 * 1024 }, 2 * 1024 * 1024)).toBe(
      'arquivo grande demais (máx. 2 MB).',
    );
  });
  it('arquivo vazio (0 byte) é aceito', () => {
    expect(attachmentIssue({ size: 0 })).toBeNull();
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

describe('splitRooms (abas "mensagens diretas" e "salas em grupo")', () => {
  const room = (id: string, kind: 'dm' | 'group', unread = 0) => ({ id, kind, unread });

  it('separa por tipo, mantém a ordem e soma as não lidas de cada aba', () => {
    const split = splitRooms([
      room('a', 'dm', 2),
      room('b', 'group', 0),
      room('c', 'dm', 3),
      room('d', 'group', 7),
    ]);

    expect(split.dm.map((r) => r.id)).toEqual(['a', 'c']);
    expect(split.group.map((r) => r.id)).toEqual(['b', 'd']);
    expect(split.unread).toEqual({ dm: 5, group: 7 });
  });

  it('lista vazia: abas vazias e zero não lidas', () => {
    expect(splitRooms([])).toEqual({ dm: [], group: [], unread: { dm: 0, group: 0 } });
  });
});

describe('sectionTitle (cabeçalho das seções da lista de salas)', () => {
  it('fechada ">", aberta "v"; (n) é a quantidade', () => {
    expect(sectionTitle('mensagens diretas', 2, false)).toBe('> mensagens diretas (2)');
    expect(sectionTitle('mensagens diretas', 2, true)).toBe('v mensagens diretas (2)');
    expect(sectionTitle('salas em grupo', 0, false)).toBe('> salas em grupo (0)');
  });
});

describe('unreadMark (símbolo na linha da sala)', () => {
  it('nada sem mensagem nova; "*" e a contagem (99+ no teto)', () => {
    expect(unreadMark(0)).toBeNull();
    expect(unreadMark(3)).toBe('* 3');
    expect(unreadMark(99)).toBe('* 99+');
  });
});

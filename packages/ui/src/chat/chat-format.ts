/** Limite do texto de uma mensagem (o mesmo do protocolo: 4.000 caracteres). */
export const MESSAGE_LIMIT = 4000;

/** Rótulo do contador de não lidas: nada para zero, `99+` a partir de 99 (o servidor para em 99). */
export function unreadLabel(count: number): string | null {
  if (count <= 0) {
    return null;
  }
  return count >= 99 ? '99+' : String(count);
}

/** Hora e minuto locais (`09:05`) de uma data ISO. */
export function messageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Caracteres (pontos de código), como o limite do protocolo conta. */
export function charCount(text: string): number {
  return [...text].length;
}

export interface ComposerState {
  count: number;
  over: boolean;
  blank: boolean;
  canSend: boolean;
}

/** O que o compositor pode fazer com o texto atual (com arquivo escolhido, a legenda é opcional). */
export function composerState(
  text: string,
  limit: number = MESSAGE_LIMIT,
  hasFile = false,
): ComposerState {
  const count = charCount(text);
  const over = count > limit;
  const blank = text.trim() === '';
  return { count, over, blank, canSend: !over && (hasFile || !blank) };
}

/** Tamanho máximo de um anexo (o mesmo do protocolo: 100 MiB). */
export const MAX_FILE_BYTES = 100 * 1024 * 1024;

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'];

/** "2,3 MB": tamanho legível (base 1024), com vírgula e sem casa decimal zerada. */
export function fileSizeLabel(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  if (unit === 0) {
    return `${bytes} B`;
  }
  return `${value.toFixed(1).replace('.', ',').replace(/,0$/, '')} ${SIZE_UNITS[unit]}`;
}

/** Por que o arquivo escolhido não pode ser enviado (`null` se pode). */
export function attachmentIssue(
  file: { size: number },
  maxBytes: number = MAX_FILE_BYTES,
): string | null {
  return file.size > maxBytes ? `arquivo grande demais (máx. ${fileSizeLabel(maxBytes)}).` : null;
}

/** `Enter` envia; `Shift+Enter` quebra a linha; durante a composição (IME) nada envia. */
export function isSendKey(event: {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
}): boolean {
  return event.key === 'Enter' && !event.shiftKey && !event.isComposing;
}

export type RoomKind = 'dm' | 'group';

export interface SplitRooms<T> {
  dm: T[];
  group: T[];
  /** Não lidas de cada aba (o contador de cada uma). */
  unread: Record<RoomKind, number>;
}

/** Separa a lista nas abas "mensagens diretas" e "salas em grupo", mantendo a ordem. */
export function splitRooms<T extends { kind: RoomKind; unread: number }>(
  rooms: T[],
): SplitRooms<T> {
  const split: SplitRooms<T> = { dm: [], group: [], unread: { dm: 0, group: 0 } };
  for (const room of rooms) {
    split[room.kind].push(room);
    split.unread[room.kind] += room.unread;
  }
  return split;
}

/** Cabeçalho de uma seção da lista: `> mensagens diretas (2)` (fechada) ou `v ...` (aberta). */
export function sectionTitle(label: string, count: number, open: boolean): string {
  return `${open ? 'v' : '>'} ${label} (${count})`;
}

/** Marca de mensagem nova na linha da sala: `* 3` (ou `* 99+`); `null` sem não lidas. */
export function unreadMark(unread: number): string | null {
  const label = unreadLabel(unread);
  return label ? `* ${label}` : null;
}

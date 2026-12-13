import type { PresenceStatus, PublicUser, RoomDetail, RoomSummary } from '@myrooms/shared-types';
import { formatFileSize } from './attachments';
import type { AttachmentTransfer, ChatMessage, RoomView } from './chat-types';
import { roomTitle, typingLabel } from './room-title';

/** Presença de uma pessoa (a lista de amigos sabe; quem não está nela fica `undefined`). */
export type PresenceOf = (userId: string) => PresenceStatus | undefined;

export interface RoomRowModel {
  id: string;
  title: string;
  avatarSeed: string;
  /** Mensagem direta ou sala em grupo (as duas abas da lista). */
  kind: 'dm' | 'group';
  /** Só nas DMs. */
  presence?: PresenceStatus;
  unread: number;
}

const PRESENCE_TEXT: Record<PresenceStatus, string> = {
  online: 'online',
  away: 'ausente',
  offline: 'offline',
};

/** Linhas da lista de salas: título, avatar, presença (DM) e não lidas. */
export function roomRows(
  rooms: RoomSummary[],
  selfId: string,
  presenceOf: PresenceOf,
): RoomRowModel[] {
  return rooms.map((room) => {
    const title = roomTitle(room, selfId);
    if (room.type !== 'dm') {
      return {
        id: room.id,
        title,
        avatarSeed: room.id,
        kind: 'group',
        unread: room.unreadCount,
      };
    }
    const other = room.members.find((m) => m.id !== selfId);
    return {
      id: room.id,
      title,
      avatarSeed: other?.id ?? room.id,
      kind: 'dm',
      presence: other ? (presenceOf(other.id) ?? 'offline') : 'offline',
      unread: room.unreadCount,
    };
  });
}

/** Total de não lidas de todas as salas (o contador do item `salas` da barra). */
export function totalUnread(rooms: RoomSummary[]): number {
  return rooms.reduce((sum, room) => sum + room.unreadCount, 0);
}

/** Linha sob o título da conversa: a presença `[online]` (DM) ou `3 membros` (grupo). */
export function chatSubtitle(detail: RoomDetail, selfId: string, presenceOf: PresenceOf): string {
  if (detail.type === 'group') {
    const n = detail.members.length;
    return n === 1 ? '1 membro' : `${n} membros`;
  }
  const other = detail.members.find((m) => m.id !== selfId);
  const presence = (other ? presenceOf(other.id) : undefined) ?? 'offline';
  return `[${PRESENCE_TEXT[presence]}]`;
}

/** O cartão do anexo como a tela o mostra (o nome é sempre texto, nunca link). */
export interface AttachmentRowModel {
  name: string;
  /** "2,3 MB"; vazio quando o anexo é ilegível. */
  sizeLabel: string;
  unreadable: boolean;
  transfer: AttachmentTransfer;
  error?: string;
}

export interface MessageRowModel {
  id: string;
  senderName: string;
  mine: boolean;
  text: string;
  /** Data ISO: a tela formata a hora. */
  createdAt: string;
  status: ChatMessage['status'];
  unreadable: boolean;
  error?: string;
  attachment?: AttachmentRowModel;
}

function attachmentRow(a: NonNullable<ChatMessage['attachment']>): AttachmentRowModel {
  return {
    name: a.name,
    sizeLabel: a.unreadable ? '' : formatFileSize(a.size),
    unreadable: a.unreadable,
    transfer: a.transfer,
    ...(a.error ? { error: a.error } : {}),
  };
}

/** Mensagens da conversa com o nome de quem enviou resolvido pelos membros da sala. */
export function messageRows(view: RoomView, selfId: string): MessageRowModel[] {
  const names = new Map((view.detail?.members ?? []).map((m) => [m.id, m.name]));
  return view.messages.map((m) => ({
    id: m.id,
    senderName: names.get(m.senderId) ?? 'alguém',
    mine: m.senderId === selfId,
    text: m.text,
    createdAt: m.createdAt,
    status: m.status,
    unreadable: m.unreadable,
    ...(m.error ? { error: m.error } : {}),
    ...(m.attachment ? { attachment: attachmentRow(m.attachment) } : {}),
  }));
}

/** "Bia está digitando..." (nunca com o nome da própria pessoa), ou `null`. */
export function typingText(view: RoomView, selfId: string): string | null {
  const names = new Map((view.detail?.members ?? []).map((m) => [m.id, m.name]));
  const typing = view.typing.filter((id) => id !== selfId).map((id) => names.get(id) ?? 'alguém');
  return typingLabel(typing);
}

/** Só quem criou um grupo gerencia os membros (DMs nunca mudam). */
export function canManageMembers(detail: RoomDetail, selfId: string): boolean {
  return detail.type === 'group' && detail.ownerId === selfId;
}

export function memberRows(
  detail: RoomDetail,
): Array<{ id: string; name: string; owner: boolean }> {
  return detail.members.map((m) => ({ id: m.id, name: m.name, owner: m.id === detail.ownerId }));
}

/** Amigos que ainda não estão na sala. */
export function memberCandidates(
  friends: PublicUser[],
  detail: RoomDetail,
): Array<{ id: string; name: string }> {
  const inside = new Set(detail.members.map((m) => m.id));
  return friends.filter((f) => !inside.has(f.id)).map((f) => ({ id: f.id, name: f.name }));
}

/** A lista completa de membros (com chave pública) para `changeMembers`, a partir dos ids. */
export function resolveMembers(
  ids: string[],
  detail: RoomDetail,
  friends: PublicUser[],
): PublicUser[] {
  const known = new Map([...friends, ...detail.members].map((u) => [u.id, u]));
  return ids.flatMap((id) => {
    const found = known.get(id);
    return found ? [found] : [];
  });
}

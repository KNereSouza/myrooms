import { useEffect, useState } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { Badge } from '../shell/badge';
import { TerminalLine } from '../terminal-line/terminal-line';
import { type RoomKind, splitRooms, unreadLabel } from './chat-format';

export type RoomPresence = 'online' | 'away' | 'offline';

export interface RoomListItem {
  id: string;
  /** Nome da outra pessoa (DM) ou da sala (grupo). */
  title: string;
  /** Semente do avatar: o id da outra pessoa (DM) ou da sala. */
  avatarSeed: string;
  /** Mensagem direta ou sala em grupo: decide em qual aba a linha aparece. */
  kind: RoomKind;
  /** Só nas DMs: a presença da outra pessoa, mostrada em texto. */
  presence?: RoomPresence | undefined;
  /** Mensagens de outras pessoas ainda não lidas. */
  unread: number;
}

export interface RoomListProps {
  /** `false` enquanto a primeira carga não terminou. */
  loaded: boolean;
  error?: string | null | undefined;
  rooms: RoomListItem[];
  activeId?: string | null | undefined;
  onSelect: (id: string) => void;
  onNew?: (() => void) | undefined;
}

const PRESENCE_LABEL: Record<RoomPresence, string> = {
  online: 'online',
  away: 'ausente',
  offline: 'offline',
};

function Row({
  room,
  active,
  onSelect,
}: {
  room: RoomListItem;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const unread = unreadLabel(room.unread);
  return (
    <li>
      <button
        type="button"
        aria-current={active ? 'true' : undefined}
        onClick={() => onSelect(room.id)}
        className={cx(
          'flex w-full cursor-pointer items-center gap-3 border-l-2 py-2 pl-3 pr-2 text-left font-mono text-sm outline-none transition-colors',
          active
            ? 'border-fg text-fg'
            : 'border-border text-muted hover:border-fg hover:text-fg focus-visible:border-fg focus-visible:text-fg',
        )}
      >
        <AsciiAvatar
          seed={room.avatarSeed}
          size="sm"
          active={room.presence === 'online' || active}
        />
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate', unread ? 'font-bold text-fg' : '')}>
            {room.title}
          </span>
          {room.presence ? (
            <span className="block text-xs text-muted">{`[${PRESENCE_LABEL[room.presence]}]`}</span>
          ) : null}
        </span>
        <Badge
          label={unread}
          aria-label={
            unread ? `${room.unread >= 99 ? 'mais de 98' : room.unread} não lidas` : undefined
          }
        />
      </button>
    </li>
  );
}

const TABS: Array<{ kind: RoomKind; label: string; empty: string }> = [
  {
    kind: 'dm',
    label: 'mensagens diretas',
    empty: 'nenhuma conversa ainda. converse com um amigo.',
  },
  { kind: 'group', label: 'salas em grupo', empty: 'nenhuma sala em grupo ainda.' },
];

function Body({
  loaded,
  error,
  rooms,
  empty,
  activeId,
  onSelect,
}: Omit<RoomListProps, 'onNew'> & { empty: string }) {
  if (!loaded) {
    return error ? (
      <TerminalLine tone="danger" role="alert">
        {error}
      </TerminalLine>
    ) : (
      <Loading />
    );
  }
  if (rooms.length === 0) {
    return <TerminalLine>{empty}</TerminalLine>;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {rooms.map((room) => (
        <Row key={room.id} room={room} active={room.id === activeId} onSelect={onSelect} />
      ))}
    </ul>
  );
}

/** As duas abas: a ativa vai entre colchetes e em `fg`; o contador de não lidas é texto. */
function Tabs({
  active,
  unread,
  onChange,
}: {
  active: RoomKind;
  unread: Record<RoomKind, number>;
  onChange: (kind: RoomKind) => void;
}) {
  return (
    <div role="tablist" aria-label="tipo de sala" className="flex flex-wrap gap-x-4 gap-y-1">
      {TABS.map((tab) => {
        const selected = tab.kind === active;
        const count = unreadLabel(unread[tab.kind]);
        return (
          <button
            key={tab.kind}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.kind)}
            className={cx(
              'cursor-pointer font-mono text-xs outline-none transition-colors focus-visible:underline underline-offset-4',
              selected ? 'font-bold text-fg' : 'text-muted hover:text-fg focus-visible:text-fg',
            )}
          >
            {selected ? `[${tab.label}]` : tab.label}
            {count ? ` ${count}` : ''}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Lista de salas da barra lateral, em duas abas: "mensagens diretas" e "salas em grupo". Cada linha
 * tem avatar, nome, presença em texto nas DMs e o contador de não lidas `[3]` / `[99+]`; a sala
 * aberta tem borda `fg` (e a aba dela abre sozinha). `nova sala` fica na aba dos grupos.
 */
export function RoomList({ onNew, ...body }: RoomListProps) {
  const split = splitRooms(body.rooms);
  const activeKind = body.rooms.find((r) => r.id === body.activeId)?.kind;
  const [tab, setTab] = useState<RoomKind>(activeKind ?? 'dm');
  useEffect(() => {
    if (activeKind) {
      setTab(activeKind);
    }
  }, [activeKind]);
  const current = TABS.find((t) => t.kind === tab) ?? TABS[0];

  return (
    <div className="flex flex-col gap-3">
      <Tabs active={tab} unread={split.unread} onChange={setTab} />
      <Body {...body} rooms={split[tab]} empty={current?.empty ?? ''} />
      {onNew && tab === 'group' ? (
        <Button variant="link" size="sm" onClick={onNew} className="self-start">
          nova sala
        </Button>
      ) : null}
    </div>
  );
}

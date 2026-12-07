import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { Badge } from '../shell/badge';
import { TerminalLine } from '../terminal-line/terminal-line';
import { unreadLabel } from './chat-format';

export type RoomPresence = 'online' | 'away' | 'offline';

export interface RoomListItem {
  id: string;
  /** Nome da outra pessoa (DM) ou da sala (grupo). */
  title: string;
  /** Semente do avatar: o id da outra pessoa (DM) ou da sala. */
  avatarSeed: string;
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

function Body({ loaded, error, rooms, activeId, onSelect }: Omit<RoomListProps, 'onNew'>) {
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
    return <TerminalLine>nenhuma sala ainda. converse com um amigo.</TerminalLine>;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {rooms.map((room) => (
        <Row key={room.id} room={room} active={room.id === activeId} onSelect={onSelect} />
      ))}
    </ul>
  );
}

/**
 * Lista de salas (DMs e grupos) da barra lateral: avatar, nome, presença em texto nas DMs e o
 * contador de não lidas `[3]` / `[99+]`. A sala aberta tem borda `fg`.
 */
export function RoomList({ onNew, ...body }: RoomListProps) {
  return (
    <div className="flex flex-col gap-3">
      <Body {...body} />
      {onNew ? (
        <Button variant="link" size="sm" onClick={onNew} className="self-start">
          nova sala
        </Button>
      ) : null}
    </div>
  );
}

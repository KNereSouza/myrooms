import { useEffect, useState } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { type RoomKind, sectionTitle, splitRooms, unreadLabel, unreadMark } from './chat-format';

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
        {unread ? (
          <span className="text-xs text-notify">
            <span aria-hidden="true">{unreadMark(room.unread)}</span>
            <span className="sr-only">
              {`${room.unread >= 99 ? 'mais de 98' : room.unread} não lidas`}
            </span>
          </span>
        ) : null}
      </button>
    </li>
  );
}

const SECTIONS: Array<{ kind: RoomKind; label: string; empty: string }> = [
  {
    kind: 'dm',
    label: 'mensagens diretas',
    empty: 'nenhuma conversa ainda. converse com um amigo.',
  },
  { kind: 'group', label: 'salas em grupo', empty: 'nenhuma sala em grupo ainda.' },
];

function Rows({
  rooms,
  empty,
  activeId,
  onSelect,
}: {
  rooms: RoomListItem[];
  empty: string;
  activeId: string | null | undefined;
  onSelect: (id: string) => void;
}) {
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

/**
 * Lista de salas da barra lateral em duas seções que abrem e fecham, separadas por uma linha:
 * `> mensagens diretas (n) *` e `> salas em grupo (n) *`. `(n)` é a quantidade e `*` marca mensagem
 * nova; a seção aberta vira `v` e mostra as salas (avatar, nome, presença em texto nas DMs e
 * `* 3` nas não lidas). A sala aberta tem borda `fg` (e a seção dela abre sozinha). `nova sala` fica no fim.
 */
export function RoomList({ onNew, loaded, error, rooms, activeId, onSelect }: RoomListProps) {
  const split = splitRooms(rooms);
  const activeKind = rooms.find((r) => r.id === activeId)?.kind;
  const [open, setOpen] = useState<RoomKind | null>(activeKind ?? 'dm');
  useEffect(() => {
    if (activeKind) {
      setOpen(activeKind);
    }
  }, [activeKind]);

  if (!loaded) {
    return error ? (
      <TerminalLine tone="danger" role="alert">
        {error}
      </TerminalLine>
    ) : (
      <Loading />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {SECTIONS.map((section) => {
        const isOpen = open === section.kind;
        return (
          <section
            key={section.kind}
            aria-label={section.label}
            className="flex flex-col gap-1 border-t border-border pt-2 first:border-t-0 first:pt-0"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : section.kind)}
              className={cx(
                'cursor-pointer py-1 text-left font-mono text-sm outline-none transition-colors focus-visible:underline underline-offset-4',
                isOpen ? 'font-bold text-fg' : 'text-muted hover:text-fg focus-visible:text-fg',
              )}
            >
              {sectionTitle(section.label, split[section.kind].length, isOpen)}
              {split.unread[section.kind] > 0 ? (
                <span className="text-notify">
                  {' '}
                  <span aria-hidden="true">*</span>
                  <span className="sr-only">mensagens novas</span>
                </span>
              ) : null}
            </button>
            {isOpen ? (
              <Rows
                rooms={split[section.kind]}
                empty={section.empty}
                activeId={activeId}
                onSelect={onSelect}
              />
            ) : null}
          </section>
        );
      })}
      {onNew ? (
        <Button variant="link" size="sm" onClick={onNew} className="self-start">
          nova sala
        </Button>
      ) : null}
    </div>
  );
}

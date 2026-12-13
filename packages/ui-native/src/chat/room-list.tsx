import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { type RoomKind, sectionTitle, splitRooms, unreadMark } from './chat-format';

export type RoomPresence = 'online' | 'away' | 'offline';

export interface RoomListItem {
  id: string;
  /** Nome da outra pessoa (DM) ou da sala (grupo). */
  title: string;
  /** Mensagem direta ou sala em grupo: decide em qual aba a linha aparece. */
  kind: RoomKind;
  /** Só nas DMs: a presença da outra pessoa, mostrada em texto. */
  presence?: RoomPresence | undefined;
  /** Mensagens de outras pessoas ainda não lidas. */
  unread: number;
}

export interface RoomListProps {
  loaded: boolean;
  error?: string | null | undefined;
  rooms: RoomListItem[];
  onSelect: (id: string) => void;
  onNew?: (() => void) | undefined;
}

const PRESENCE_LABEL: Record<RoomPresence, string> = {
  online: 'online',
  away: 'ausente',
  offline: 'offline',
};

/** O que o leitor de tela diz da linha: nome, presença e quantas não lidas. */
function describe(room: RoomListItem): string {
  const parts = [room.title];
  if (room.presence) {
    parts.push(PRESENCE_LABEL[room.presence]);
  }
  if (room.unread > 0) {
    parts.push(room.unread >= 99 ? 'mais de 98 não lidas' : `${room.unread} não lidas`);
  }
  return parts.join(', ');
}

function Row({ room, onSelect }: { room: RoomListItem; onSelect: (id: string) => void }) {
  const palette = usePalette();
  const unread = unreadMark(room.unread);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describe(room)}
      onPress={() => onSelect(room.id)}
      style={({ pressed }) => ({
        borderLeftWidth: 2,
        borderLeftColor: pressed ? palette.fg : palette.border,
        paddingLeft: spacing[3],
        paddingVertical: spacing[3],
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
      })}
    >
      <View style={{ flex: 1 }}>
        <MonoText numberOfLines={1} bold={Boolean(unread)}>
          {room.title}
        </MonoText>
        {room.presence ? (
          <MonoText size="xs" tone={room.presence === 'online' ? 'ok' : 'muted'}>
            {`[${PRESENCE_LABEL[room.presence]}]`}
          </MonoText>
        ) : null}
      </View>
      {unread ? (
        <MonoText size="xs" tone="notify">
          {unread}
        </MonoText>
      ) : null}
    </Pressable>
  );
}

/** `*` depois do título da seção, na cor `notify`, quando há mensagem nova nela. */
const NEW_MARK = ' *';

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
  onSelect,
}: {
  rooms: RoomListItem[];
  empty: string;
  onSelect: (id: string) => void;
}) {
  if (rooms.length === 0) {
    return <TerminalLine>{empty}</TerminalLine>;
  }
  return (
    <View style={{ gap: spacing[1] }}>
      {rooms.map((room) => (
        <Row key={room.id} room={room} onSelect={onSelect} />
      ))}
    </View>
  );
}

/** Cabeçalho da seção: `> mensagens diretas (2) *`; aberta vira `v`. Tocar abre ou fecha. */
function SectionHeader({
  label,
  count,
  unread,
  open,
  onToggle,
}: {
  label: string;
  count: number;
  unread: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${label}, ${count}${unread > 0 ? ', com mensagens novas' : ''}`}
      onPress={onToggle}
      style={{ minHeight: 48, justifyContent: 'center' }}
    >
      <MonoText bold={open} tone={open ? 'fg' : 'muted'}>
        {sectionTitle(label, count, open)}
        {unread > 0 ? (
          <MonoText bold tone="notify">
            {NEW_MARK}
          </MonoText>
        ) : null}
      </MonoText>
    </Pressable>
  );
}

/**
 * Lista de salas (mobile) em duas seções que abrem e fecham, separadas por uma linha:
 * `> mensagens diretas (n) *` e `> salas em grupo (n) *`. `(n)` é a quantidade e `*` marca mensagem
 * nova; a seção aberta vira `v` e mostra as salas (presença em texto nas DMs e `* 3` nas não lidas).
 * A linha toda é o alvo do toque (mínimo 48 de altura). `nova sala` fica no fim.
 */
export function RoomList({ onNew, loaded, error, rooms, onSelect }: RoomListProps) {
  const palette = usePalette();
  const [open, setOpen] = useState<RoomKind | null>('dm');
  const split = splitRooms(rooms);

  if (!loaded) {
    return error ? (
      <TerminalLine tone="danger" accessibilityRole="alert">
        {error}
      </TerminalLine>
    ) : (
      <Loading />
    );
  }
  return (
    <View style={{ gap: spacing[3] }}>
      {SECTIONS.map((section, index) => (
        <View
          key={section.kind}
          style={
            index > 0
              ? { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: spacing[1] }
              : undefined
          }
        >
          <SectionHeader
            label={section.label}
            count={split[section.kind].length}
            unread={split.unread[section.kind]}
            open={open === section.kind}
            onToggle={() => setOpen(open === section.kind ? null : section.kind)}
          />
          {open === section.kind ? (
            <Rows rooms={split[section.kind]} empty={section.empty} onSelect={onSelect} />
          ) : null}
        </View>
      ))}
      {onNew ? (
        <View style={{ flexDirection: 'row' }}>
          <Button variant="link" label="nova sala" onPress={onNew} />
        </View>
      ) : null}
    </View>
  );
}

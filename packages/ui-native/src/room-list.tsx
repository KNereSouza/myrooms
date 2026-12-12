import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from './button';
import { type RoomKind, splitRooms, unreadLabel } from './chat-format';
import { Loading } from './loading';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { spacing, usePalette } from './theme';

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
  const unread = unreadLabel(room.unread);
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
      {unread ? <MonoText size="xs">{`[${unread}]`}</MonoText> : null}
    </Pressable>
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
  onSelect,
}: Omit<RoomListProps, 'onNew'> & { empty: string }) {
  if (!loaded) {
    return error ? (
      <TerminalLine tone="danger" accessibilityRole="alert">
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
    <View style={{ gap: spacing[1] }}>
      {rooms.map((room) => (
        <Row key={room.id} room={room} onSelect={onSelect} />
      ))}
    </View>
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
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing[6] }}>
      {TABS.map((tab) => {
        const selected = tab.kind === active;
        const count = unreadLabel(unread[tab.kind]);
        const reading = count
          ? `, ${unread[tab.kind] >= 99 ? 'mais de 98' : unread[tab.kind]} não lidas`
          : '';
        return (
          <Pressable
            key={tab.kind}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label}${reading}`}
            hitSlop={8}
            onPress={() => onChange(tab.kind)}
            style={{ minHeight: 40, justifyContent: 'center' }}
          >
            <MonoText size="xs" tone={selected ? 'fg' : 'muted'} bold={selected}>
              {selected ? `[${tab.label}]` : tab.label}
              {count ? ` ${count}` : ''}
            </MonoText>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Lista de salas (mobile), em duas abas: "mensagens diretas" e "salas em grupo". Cada linha tem
 * nome, presença em texto nas DMs e o contador `[3]` / `[99+]`; a linha toda é o alvo do toque
 * (mínimo 48 de altura). `nova sala` fica na aba dos grupos.
 */
export function RoomList({ onNew, ...body }: RoomListProps) {
  const [tab, setTab] = useState<RoomKind>('dm');
  const split = splitRooms(body.rooms);
  const current = TABS.find((t) => t.kind === tab) ?? TABS[0];
  return (
    <View style={{ gap: spacing[3] }}>
      <Tabs active={tab} unread={split.unread} onChange={setTab} />
      <Body {...body} rooms={split[tab]} empty={current?.empty ?? ''} />
      {onNew && tab === 'group' ? (
        <View style={{ flexDirection: 'row' }}>
          <Button variant="link" label="nova sala" onPress={onNew} />
        </View>
      ) : null}
    </View>
  );
}

import { Pressable, View } from 'react-native';
import { Button } from './button';
import { unreadLabel } from './chat-format';
import { Loading } from './loading';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { spacing, usePalette } from './theme';

export type RoomPresence = 'online' | 'away' | 'offline';

export interface RoomListItem {
  id: string;
  /** Nome da outra pessoa (DM) ou da sala (grupo). */
  title: string;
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

function Body({ loaded, error, rooms, onSelect }: Omit<RoomListProps, 'onNew'>) {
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
    return <TerminalLine>nenhuma sala ainda. converse com um amigo.</TerminalLine>;
  }
  return (
    <View style={{ gap: spacing[1] }}>
      {rooms.map((room) => (
        <Row key={room.id} room={room} onSelect={onSelect} />
      ))}
    </View>
  );
}

/**
 * Lista de salas (mobile): nome, presença em texto nas DMs e o contador `[3]` / `[99+]`. A linha
 * toda é o alvo do toque (mínimo 48 de altura).
 */
export function RoomList({ onNew, ...body }: RoomListProps) {
  return (
    <View style={{ gap: spacing[3] }}>
      <Body {...body} />
      {onNew ? (
        <View style={{ flexDirection: 'row' }}>
          <Button variant="link" label="nova sala" onPress={onNew} />
        </View>
      ) : null}
    </View>
  );
}

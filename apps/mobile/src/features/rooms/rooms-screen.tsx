import { roomRows } from '@myrooms/client-core';
import { friendsView } from '@myrooms/shared-types';
import { RoomList } from '@myrooms/ui-native';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { Screen } from '../../app/screen';
import { useServices } from '../../shared/services/index';

export interface RoomsScreenProps {
  onOpen: (roomId: string) => void;
  onNew: () => void;
}

/** Aba salas: DMs e grupos, com presença em texto e não lidas. Tocar abre a conversa por cima das abas. */
export function RoomsScreen({ onOpen, onNew }: RoomsScreenProps) {
  const { chat, friends, selfId } = useServices();
  const state = useStore(chat);
  const friendsState = useStore(friends, (s) => s.friends);
  const presence = useMemo(
    () => new Map(friendsView(friendsState).map((f) => [f.user.id, f.presence])),
    [friendsState],
  );
  return (
    <Screen>
      <RoomList
        loaded={state.loaded}
        error={state.error}
        rooms={roomRows(state.rooms, selfId, (id) => presence.get(id))}
        onSelect={onOpen}
        onNew={onNew}
      />
    </Screen>
  );
}

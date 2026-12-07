import { roomRows } from '@myrooms/client-core';
import { friendsView } from '@myrooms/shared-types';
import { Heading, RoomList } from '@myrooms/ui';
import { useMemo } from 'react';
import { Outlet, useMatch, useNavigate } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';

/**
 * Salas: a lista (DMs e grupos, com presença e não lidas) à esquerda e a conversa aberta à direita
 * (`/salas/:id`), ou o formulário de nova sala (`/salas/nova`).
 */
export function RoomsScreen() {
  const { chat, friends, selfId } = useServices();
  const state = useStore(chat);
  const friendsState = useStore(friends, (s) => s.friends);
  const navigate = useNavigate();
  const match = useMatch('/salas/:roomId');
  const presence = useMemo(
    () => new Map(friendsView(friendsState).map((f) => [f.user.id, f.presence])),
    [friendsState],
  );

  return (
    <div className="flex h-[calc(100vh-7rem)] gap-6">
      <aside
        aria-label="lista de salas"
        className="flex w-64 shrink-0 flex-col gap-4 overflow-y-auto"
      >
        <Heading level={1} prefix={null}>
          salas
        </Heading>
        <RoomList
          loaded={state.loaded}
          error={state.error}
          rooms={roomRows(state.rooms, selfId, (id) => presence.get(id))}
          activeId={match?.params.roomId ?? null}
          onSelect={(id) => void navigate(`/salas/${id}`)}
          onNew={() => void navigate('/salas/nova')}
        />
      </aside>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}

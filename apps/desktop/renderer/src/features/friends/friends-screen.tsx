import { createFriendsStore } from '@myrooms/client-core';
import { friendsView } from '@myrooms/shared-types';
import { FriendsPanel, type OwnPresence } from '@myrooms/ui';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';

/**
 * Amigos e presença, ligados à API e ao tempo real. Ao montar abre a conexão (o main usa o cookie da
 * sessão) e carrega a lista; ao desmontar (sair da conta, fechar) encerra. Ligar e desligar são
 * idempotentes no main, então remontar é seguro.
 */
export function FriendsScreen() {
  const [store] = useState(() => createFriendsStore(window.myrooms.friends));
  const state = useStore(store);
  const [ownPresence, setOwnPresence] = useState<OwnPresence>('online');

  useEffect(() => {
    const { handleEvent, setConnected, load } = store.getState();
    const offEvent = window.myrooms.realtime.onEvent(handleEvent);
    const offConnection = window.myrooms.realtime.onConnection(setConnected);
    void window.myrooms.realtime.start();
    void load();
    return () => {
      offEvent();
      offConnection();
      void window.myrooms.realtime.stop();
    };
  }, [store]);

  const { list } = state.friends;
  const row = (r: (typeof list.incoming)[number]) => ({
    id: r.id,
    userId: r.user.id,
    name: r.user.name,
  });

  return (
    <FriendsPanel
      loaded={state.loaded}
      error={state.error}
      connected={state.connected}
      ownPresence={ownPresence}
      onOwnPresenceChange={(status) => {
        setOwnPresence(status);
        void window.myrooms.realtime.setPresence(status);
      }}
      friends={friendsView(state.friends).map((f) => ({ ...row(f), presence: f.presence }))}
      incoming={list.incoming.map(row)}
      outgoing={list.outgoing.map(row)}
      blocked={list.blocked.map(row)}
      onRequest={state.request}
      onAccept={(id) => state.respond(id, 'accept')}
      onReject={(id) => state.respond(id, 'reject')}
      onBlock={(id) => state.respond(id, 'block')}
      onRemove={state.remove}
    />
  );
}

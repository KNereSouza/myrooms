import {
  createFriendsApi,
  createFriendsStore,
  createRealtime,
  fromWebSocket,
  nativeSocketHeaders,
  toWebSocketUrl,
  type WebSocketLike,
} from '@myrooms/client-core';
import { friendsView } from '@myrooms/shared-types';
import { FriendsPanel, type OwnPresence } from '@myrooms/ui-native';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useStore } from 'zustand';
import { API_URL } from '../../shared/api/config';
import { authClient } from '../../shared/api/index';

/** O `WebSocket` do React Native aceita `headers` no 3º argumento (os tipos DOM não o conhecem). */
type NativeWebSocket = new (
  url: string,
  protocols: string | string[] | undefined,
  options: { headers: Record<string, string> },
) => WebSocketLike;

/** Estado, rede e tempo real de amigos; o `FriendsPanel` do design system só desenha. */
function createFriends() {
  const store = createFriendsStore(
    createFriendsApi({
      fetch,
      baseUrl: API_URL,
      getCookie: () => authClient.getCookie(),
    }),
  );
  const state = store.getState();
  const realtime = createRealtime({
    // O cookie vai no handshake, como no desktop.
    connect: async () =>
      fromWebSocket(
        new (WebSocket as unknown as NativeWebSocket)(toWebSocketUrl(API_URL), undefined, {
          headers: nativeSocketHeaders(await authClient.getCookie()),
        }),
      ),
    onEvent: state.handleEvent,
    onConnection: state.setConnected,
  });
  return { store, realtime };
}

/**
 * Amigos e presença. Com o app em primeiro plano a conexão fica aberta; em segundo plano ela é
 * fechada (o sistema a derrubaria de qualquer jeito) e os amigos veem você offline. Ao voltar,
 * reconecta e recarrega a lista.
 */
export function FriendsScreen() {
  const [{ store, realtime }] = useState(createFriends);
  const state = useStore(store);
  const [ownPresence, setOwnPresence] = useState<OwnPresence>('online');

  useEffect(() => {
    const sync = (appState: string) => {
      if (appState === 'active') {
        realtime.start();
        void store.getState().load();
      } else {
        realtime.stop();
      }
    };
    sync(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', sync);
    return () => {
      subscription.remove();
      realtime.stop();
    };
  }, [store, realtime]);

  const { list } = state.friends;
  const row = (r: (typeof list.incoming)[number]) => ({ id: r.id, name: r.user.name });

  return (
    <FriendsPanel
      loaded={state.loaded}
      error={state.error}
      connected={state.connected}
      ownPresence={ownPresence}
      onOwnPresenceChange={(status) => {
        setOwnPresence(status);
        realtime.setPresence(status);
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

import {
  changeVaultFlow,
  createAccountApi,
  createFriendsApi,
  createFriendsStore,
  createIdlePresence,
  createPreferencesStore,
  createRealtime,
  createSessionsStore,
  fromWebSocket,
  nativeSocketHeaders,
  toWebSocketUrl,
  type WebSocketLike,
} from '@myrooms/client-core';
import { changePassphrase as rewrapVault } from '@myrooms/crypto-core';
import { type OwnPresence, setForcedReducedMotion } from '@myrooms/ui-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Appearance, AppState, View } from 'react-native';
import { useStore } from 'zustand';
import { useSignOut } from '../features/auth/index';
import { API_URL } from '../shared/api/config';
import { authClient, fetchMe } from '../shared/api/index';
import { type AppServices, ServicesContext } from '../shared/services/index';

/** O `WebSocket` do React Native aceita `headers` no 3º argumento (os tipos DOM não o conhecem). */
type NativeWebSocket = new (
  url: string,
  protocols: string | string[] | undefined,
  options: { headers: Record<string, string> },
) => WebSocketLike;

const COLOR_SCHEME = { sistema: 'auto', claro: 'light', escuro: 'dark' } as const;

const api = { fetch, baseUrl: API_URL, getCookie: () => authClient.getCookie() };

function createStores() {
  return {
    friends: createFriendsStore(createFriendsApi(api)),
    sessions: createSessionsStore(createAccountApi(api)),
    preferences: createPreferencesStore(AsyncStorage),
  };
}

/**
 * Serviços do app logado: stores de amigos, sessões e preferências, a conexão em tempo real e o
 * ausente automático. Com o app em primeiro plano a conexão fica aberta; em segundo plano ela é
 * fechada (o sistema a derrubaria de qualquer jeito) e os amigos veem você offline.
 */
export function AppServicesProvider({ children }: { children: ReactNode }) {
  const [stores] = useState(createStores);
  const [ownPresence, setOwn] = useState<OwnPresence>('online');
  const ownRef = useRef<OwnPresence>(ownPresence);
  const signOut = useSignOut();
  const prefs = useStore(stores.preferences, (s) => s.preferences);

  const [realtime] = useState(() => {
    const state = stores.friends.getState();
    return createRealtime({
      connect: async () =>
        fromWebSocket(
          new (WebSocket as unknown as NativeWebSocket)(toWebSocketUrl(API_URL), undefined, {
            headers: nativeSocketHeaders(await authClient.getCookie()),
          }),
        ),
      onEvent: state.handleEvent,
      onConnection: state.setConnected,
      // Sessão encerrada em outro aparelho (ou conta banida): vai ao login, sem reconectar.
      onEnded: () => void signOut(),
    });
  });

  const [idle] = useState(() =>
    createIdlePresence({
      minutes: 10,
      choice: () => ownRef.current,
      apply: (status) => realtime.setPresence(status),
    }),
  );

  useEffect(() => {
    void stores.preferences.getState().load();
    const sync = (appState: string) => {
      if (appState === 'active') {
        realtime.start();
        idle.start();
        idle.activity();
        void stores.friends.getState().load();
      } else {
        idle.stop();
        realtime.stop();
      }
    };
    sync(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', sync);
    return () => {
      subscription.remove();
      idle.stop();
      realtime.stop();
    };
  }, [stores, realtime, idle]);

  useEffect(() => {
    idle.setMinutes(prefs.autoAwayMinutes);
  }, [idle, prefs.autoAwayMinutes]);

  useEffect(() => {
    setForcedReducedMotion(prefs.motion === 'sempre');
  }, [prefs.motion]);

  useEffect(() => {
    Appearance.setColorScheme(COLOR_SCHEME[prefs.theme]);
  }, [prefs.theme]);

  const services = useMemo<AppServices>(
    () => ({
      ...stores,
      ownPresence,
      setOwnPresence(status) {
        ownRef.current = status;
        setOwn(status);
        idle.choiceChanged();
        realtime.setPresence(status);
      },
      changePassphrase: (current, next) =>
        changeVaultFlow(
          {
            loadVault: async () => {
              const me = await fetchMe();
              return me.encryptedPrivateKey && me.keySalt
                ? {
                    encryptedPrivateKey: me.encryptedPrivateKey,
                    keySalt: me.keySalt,
                    keyParams: me.keyParams,
                  }
                : null;
            },
            change: (cur, nxt, vault) => rewrapVault({ current: cur, next: nxt, vault }),
            send: (input) => createAccountApi(api).changeVault(input),
          },
          { current, next },
        ),
    }),
    [stores, ownPresence, idle, realtime],
  );

  return (
    <ServicesContext.Provider value={services}>
      {/* Toque em qualquer lugar conta como atividade (reinicia o ausente automático). */}
      <View style={{ flex: 1 }} onTouchStart={() => idle.activity()}>
        {children}
      </View>
    </ServicesContext.Provider>
  );
}

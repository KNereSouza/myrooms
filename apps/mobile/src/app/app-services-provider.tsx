import {
  changeVaultFlow,
  createAccountApi,
  createCallStore,
  createCallsApi,
  createChatStore,
  createFriendsApi,
  createFriendsStore,
  createIdlePresence,
  createPreferencesStore,
  createRealtime,
  createRoomsApi,
  createSessionsStore,
  createStorageApi,
  fromWebSocket,
  nativeSocketHeaders,
  toWebSocketUrl,
  type WebSocketLike,
} from '@myrooms/client-core';
import { changePassphrase as rewrapVault } from '@myrooms/crypto-core';
import type { ClientWsEvent } from '@myrooms/shared-types';
import { type OwnPresence, setForcedReducedMotion } from '@myrooms/ui-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Appearance, AppState, View } from 'react-native';
import { useStore } from 'zustand';
import { useSignOut } from '../features/auth/index';
import { bindCallService, createMobileCall, nativeCallService } from '../features/media-call/index';
import { API_URL } from '../shared/api/config';
import { authClient, fetchMe } from '../shared/api/index';
import { type AppServices, ServicesContext } from '../shared/services/index';
import { useCryptoSession } from '../shared/store/index';

/** O `WebSocket` do React Native aceita `headers` no 3º argumento (os tipos DOM não o conhecem). */
type NativeWebSocket = new (
  url: string,
  protocols: string | string[] | undefined,
  options: { headers: Record<string, string> },
) => WebSocketLike;

const COLOR_SCHEME = { sistema: 'auto', claro: 'light', escuro: 'dark' } as const;

const api = { fetch, baseUrl: API_URL, getCookie: () => authClient.getCookie() };

/** Quem está logada (id e chave pública); a chave privada vem do cofre aberto, só da memória. */
interface SelfRef {
  current: { id: string; publicKey: string | null } | null;
}

/** O realtime nasce depois dos stores (precisa dos handlers deles); o chat envia por esta ponte. */
type Sender = (event: ClientWsEvent) => boolean;

function createStores(self: SelfRef, send: Sender) {
  const chat = createChatStore({
    api: createRoomsApi(api),
    storage: createStorageApi(api),
    send,
    self: () => {
      const me = self.current;
      const privateKey = useCryptoSession.getState().privateKey;
      return me?.publicKey && privateKey
        ? { id: me.id, publicKey: me.publicKey, privateKey }
        : null;
    },
  });
  const mobileCall = createMobileCall();
  const call = createCallStore({
    api: createCallsApi(api),
    transport: mobileCall.transport,
    keys: {
      callKey: (roomId) => chat.getState().callKey(roomId),
      refreshRoom: (roomId) => chat.getState().refreshRoom(roomId),
    },
    selfId: () => self.current?.id ?? null,
    name: (roomId, userId) =>
      chat.getState().views[roomId]?.detail?.members.find((m) => m.id === userId)?.name ?? 'alguém',
  });
  return {
    friends: createFriendsStore(createFriendsApi(api)),
    chat,
    call,
    videoRef: mobileCall.videoRef,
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
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const selfRef = useRef<SelfRef['current']>(null);
  selfRef.current = user ? { id: user.id, publicKey: user.publicKey ?? null } : null;
  const senderRef = useRef<Sender>(() => false);
  const [stores] = useState(() => createStores(selfRef, (event) => senderRef.current(event)));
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
      onEvent: (event) => {
        state.handleEvent(event);
        void stores.chat.getState().handleEvent(event);
        stores.call.getState().handleEvent(event);
      },
      onConnection: (up) => {
        state.setConnected(up);
        stores.chat.getState().setConnected(up);
        if (up) {
          void stores.call.getState().loadActive();
        }
      },
      // Sessão encerrada em outro aparelho (ou conta banida): vai ao login, sem reconectar.
      onEnded: () => void signOut(),
    });
  });

  senderRef.current = (event) => realtime.send(event);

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
        void stores.chat.getState().loadRooms();
        void stores.call.getState().loadActive();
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

  // Sair (ou bloquear): as RoomKeys, o texto decifrado e a chamada (com a chave dela) saem da memória.
  // Android: o serviço em primeiro plano da chamada (notificação `em chamada` com `[sair]`).
  useEffect(() => {
    const service = nativeCallService();
    return service ? bindCallService(stores.call, service) : undefined;
  }, [stores]);

  useEffect(
    () => () => {
      stores.call.getState().lock();
      stores.chat.getState().lock();
    },
    [stores],
  );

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
      selfId: user?.id ?? '',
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
    [stores, ownPresence, idle, realtime, user?.id],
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

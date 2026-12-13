import {
  changeVaultFlow,
  createCallStore,
  createChatStore,
  createFriendsStore,
  createIdlePresence,
  createPreferencesStore,
  createSessionsStore,
} from '@myrooms/client-core';
import { changePassphrase as rewrapVault } from '@myrooms/crypto-core';
import type { OwnPresence } from '@myrooms/ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useSignOut } from '../features/auth/index';
import { createDesktopCall } from '../features/media-call/index';
import { fetchMe, useSession } from '../shared/api/index';
import { type AppServices, ServicesContext } from '../shared/services/index';
import { createScreenPickerStore } from '../shared/services/screen-picker-store';
import { useCryptoSession } from '../shared/store/index';

/** Sondagem da atividade do sistema: o ausente automático tem granularidade de 15 s. */
const IDLE_POLL_MS = 15_000;

/** Quem está logada (id e chave pública); a chave privada vem do cofre aberto, só da memória. */
interface SelfRef {
  current: { id: string; publicKey: string | null } | null;
}

function createStores(self: SelfRef) {
  const chat = createChatStore({
    api: window.myrooms.rooms,
    send: (event) => window.myrooms.realtime.send(event),
    storage: window.myrooms.storage,
    self: () => {
      const me = self.current;
      const privateKey = useCryptoSession.getState().privateKey;
      return me?.publicKey && privateKey
        ? { id: me.id, publicKey: me.publicKey, privateKey }
        : null;
    },
  });
  const screenPicker = createScreenPickerStore((options) =>
    window.myrooms.media.getSources(options),
  );
  const desktopCall = createDesktopCall({
    pick: () => screenPicker.getState().request(),
    select: (sourceId, withSystemAudio) =>
      window.myrooms.media.selectSource(sourceId, withSystemAudio),
  });
  const call = createCallStore({
    api: window.myrooms.calls,
    transport: desktopCall.transport,
    keys: {
      callKey: (roomId) => chat.getState().callKey(roomId),
      refreshRoom: (roomId) => chat.getState().refreshRoom(roomId),
    },
    selfId: () => self.current?.id ?? null,
    name: (roomId, userId) =>
      chat.getState().views[roomId]?.detail?.members.find((m) => m.id === userId)?.name ?? 'alguém',
  });
  return {
    friends: createFriendsStore(window.myrooms.friends),
    chat,
    call,
    screenPicker,
    attachVideo: desktopCall.attachVideo,
    sessions: createSessionsStore(window.myrooms.account),
    preferences: createPreferencesStore(window.localStorage),
  };
}

/**
 * Serviços do app logado: stores de amigos, sessões e preferências, a conexão em tempo real (abre
 * ao montar, fecha ao desmontar) e o ausente automático. Fica acima das rotas, então a presença e o
 * contador de pedidos do shell não dependem de qual tela está aberta.
 */
export function AppServicesProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const selfRef = useRef<SelfRef['current']>(null);
  selfRef.current = user ? { id: user.id, publicKey: user.publicKey } : null;
  const [stores] = useState(() => createStores(selfRef));
  const [ownPresence, setOwn] = useState<OwnPresence>('online');
  const ownRef = useRef<OwnPresence>(ownPresence);
  const signOut = useSignOut();
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;
  const minutes = useStore(stores.preferences, (s) => s.preferences.autoAwayMinutes);
  const motion = useStore(stores.preferences, (s) => s.preferences.motion);

  // O relógio é um só por sessão; o prazo muda por `setMinutes`.
  const [idle] = useState(() =>
    createIdlePresence({
      minutes: stores.preferences.getState().preferences.autoAwayMinutes,
      choice: () => ownRef.current,
      apply: (status) => void window.myrooms.realtime.setPresence(status),
    }),
  );

  useEffect(() => {
    const { handleEvent, setConnected, load } = stores.friends.getState();
    const chat = stores.chat.getState();
    const call = stores.call.getState();
    const offEvent = window.myrooms.realtime.onEvent((event) => {
      handleEvent(event);
      void chat.handleEvent(event);
      call.handleEvent(event);
    });
    const offConnection = window.myrooms.realtime.onConnection((up) => {
      setConnected(up);
      chat.setConnected(up);
      if (up) {
        void call.loadActive();
      }
    });
    // Sessão encerrada em outro aparelho (ou conta banida): vai ao login, sem reconectar.
    const offEnded = window.myrooms.realtime.onEnded(() => void signOutRef.current());
    void window.myrooms.realtime.start();
    void load();
    void chat.loadRooms();
    void call.loadActive();
    void stores.preferences.getState().load();
    return () => {
      offEvent();
      offConnection();
      offEnded();
      void window.myrooms.realtime.stop();
    };
  }, [stores]);

  // Sair (ou bloquear): as RoomKeys, o texto decifrado e a chamada (com a chave dela) saem da memória.
  useEffect(
    () => () => {
      stores.call.getState().lock();
      stores.chat.getState().lock();
    },
    [stores],
  );

  // Fechar a janela ou sair do app: desconecta e para o microfone, a câmera e a tela (item 69).
  useEffect(() => {
    const leave = () => void stores.call.getState().leave();
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [stores]);

  useEffect(() => {
    idle.setMinutes(minutes);
  }, [idle, minutes]);

  useEffect(() => {
    idle.start();
    const poll = setInterval(() => {
      void window.myrooms.system.idleSeconds().then((seconds) => {
        if (seconds * 1000 < IDLE_POLL_MS) {
          idle.activity();
        }
      });
    }, IDLE_POLL_MS);
    return () => {
      clearInterval(poll);
      idle.stop();
    };
  }, [idle]);

  useEffect(() => {
    const root = document.documentElement;
    if (motion === 'sempre') {
      root.dataset.motion = 'reduced';
    } else {
      delete root.dataset.motion;
    }
  }, [motion]);

  const services = useMemo<AppServices>(
    () => ({
      ...stores,
      selfId: user?.id ?? '',
      ownPresence,
      setOwnPresence(status) {
        ownRef.current = status;
        setOwn(status);
        idle.choiceChanged();
        void window.myrooms.realtime.setPresence(status);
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
            send: (input) => window.myrooms.account.changeVault(input),
          },
          { current, next },
        ),
    }),
    [stores, ownPresence, idle, user?.id],
  );

  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

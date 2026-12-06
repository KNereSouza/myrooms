import {
  changeVaultFlow,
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
import { fetchMe } from '../shared/api/index';
import { type AppServices, ServicesContext } from '../shared/services/index';

/** Sondagem da atividade do sistema: o ausente automático tem granularidade de 15 s. */
const IDLE_POLL_MS = 15_000;

function createStores() {
  return {
    friends: createFriendsStore(window.myrooms.friends),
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
  const [stores] = useState(createStores);
  const [ownPresence, setOwn] = useState<OwnPresence>('online');
  const ownRef = useRef<OwnPresence>(ownPresence);
  const signOut = useSignOut();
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
    const offEvent = window.myrooms.realtime.onEvent(handleEvent);
    const offConnection = window.myrooms.realtime.onConnection(setConnected);
    // Sessão encerrada em outro aparelho (ou conta banida): vai ao login, sem reconectar.
    const offEnded = window.myrooms.realtime.onEnded(() => void signOut());
    void window.myrooms.realtime.start();
    void load();
    void stores.preferences.getState().load();
    return () => {
      offEvent();
      offConnection();
      offEnded();
      void window.myrooms.realtime.stop();
    };
  }, [stores, signOut]);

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
    [stores, ownPresence, idle],
  );

  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

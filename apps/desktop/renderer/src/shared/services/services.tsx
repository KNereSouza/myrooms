import type {
  CallStoreState,
  ChatState,
  FriendsStoreState,
  PreferencesState,
  SessionsState,
} from '@myrooms/client-core';
import type { OwnPresence } from '@myrooms/ui';
import { createContext, useContext } from 'react';
import type { StoreApi } from 'zustand';
import type { ScreenPickerState } from './screen-picker-store';

/** O que as telas recebem do shell: stores e ações compartilhadas (uma instância por sessão). */
export interface AppServices {
  /** Id da pessoa logada (vazio só enquanto a sessão carrega). */
  selfId: string;
  friends: StoreApi<FriendsStoreState>;
  /** Salas e mensagens (as RoomKeys vivem só na memória desta store). */
  chat: StoreApi<ChatState>;
  /** A chamada em curso (no máximo uma) e quem está em chamada em cada sala. */
  call: StoreApi<CallStoreState>;
  /** O seletor de tela ou janela para compartilhar. */
  screenPicker: StoreApi<ScreenPickerState>;
  /** Põe a câmera ou a tela de um participante num `<video>`; devolve quem solta. */
  attachVideo(identity: string, element: HTMLVideoElement, source: 'camera' | 'screen'): () => void;
  sessions: StoreApi<SessionsState>;
  preferences: StoreApi<PreferencesState>;
  /** Presença que a pessoa escolheu (o ausente automático não a altera). */
  ownPresence: OwnPresence;
  setOwnPresence(status: OwnPresence): void;
  /** Troca a frase-senha: `null` se deu certo ou a mensagem do erro. */
  changePassphrase(current: string, next: string): Promise<string | null>;
}

export const ServicesContext = createContext<AppServices | null>(null);

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) {
    throw new Error('useServices fora do AppServicesProvider');
  }
  return services;
}

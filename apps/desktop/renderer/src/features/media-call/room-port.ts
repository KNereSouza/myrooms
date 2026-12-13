import type { TransportParticipant } from '@myrooms/client-core';

/** O que a sala do LiveKit avisa ao adaptador (já traduzido; o SDK fica atrás da porta). */
export type RoomSignal =
  | { type: 'participants'; participants: TransportParticipant[] }
  | { type: 'reconnecting' }
  | { type: 'reconnected' }
  /** `left`: a saída que nós pedimos; `duplicate`: a mesma pessoa entrou em outro aparelho. */
  | { type: 'disconnected'; reason: 'left' | 'duplicate' | 'lost' };

/**
 * Uma sala de chamada, sem nada do SDK à vista. A implementação real (`livekit-room.ts`) fala com o
 * `livekit-client`; o adaptador (`livekit-transport.ts`) e seus testes só conhecem esta porta.
 */
export interface RoomPort {
  /** Cria o worker e o provedor de chave, grava a chave e liga o E2EE. `false` se não ficou ligado. */
  prepareE2ee(key: ArrayBuffer): Promise<boolean>;
  /** Lança se não conectar. */
  connect(url: string, token: string): Promise<void>;
  /** Lançam o erro do navegador (`NotAllowedError` quando a permissão foi negada). */
  setMicrophone(on: boolean): Promise<void>;
  setCamera(on: boolean): Promise<void>;
  disconnect(): Promise<void>;
  subscribe(listener: (signal: RoomSignal) => void): () => void;
}

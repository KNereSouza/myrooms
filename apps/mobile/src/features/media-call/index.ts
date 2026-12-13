/**
 * Feature `media-call` (celular): a chamada de voz e vídeo. O `livekit-client` fica aqui dentro,
 * atrás de `CallTransport`; o resto do app só conhece o `createCallStore` (client-core).
 */
import { type CallTransport, createRoomTransport } from '@myrooms/client-core';
import { createMobileRoom, type MobileRoom } from './livekit-room';

export { CallPanel } from './call-panel';

export interface MobileCall {
  transport: CallTransport;
  /** A câmera de um participante para o `VideoTrack`; `undefined` sem vídeo. */
  videoRef(identity: string): ReturnType<MobileRoom['videoRef']>;
}

/** O transporte do celular (uma sala do LiveKit por chamada), sem compartilhar tela (fase 12). */
export function createMobileCall(): MobileCall {
  let current: MobileRoom | null = null;
  const transport = createRoomTransport(() => {
    current = createMobileRoom();
    return current;
  });
  return { transport, videoRef: (identity) => current?.videoRef(identity) };
}

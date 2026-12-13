/**
 * Feature `media-call` (desktop): a chamada de voz e vídeo. O `livekit-client` fica aqui dentro,
 * atrás de `CallTransport`; o resto do app só conhece o `createCallStore` (client-core).
 */
import { type CallTransport, createRoomTransport, type ScreenSelector } from '@myrooms/client-core';
import { createLiveKitRoom, type LiveKitRoom } from './livekit-room';

export { CallPanel } from './call-panel';

export interface DesktopCall {
  transport: CallTransport;
  /** Põe a câmera ou a tela de um participante num `<video>`; devolve quem solta. */
  attachVideo(identity: string, element: HTMLVideoElement): () => void;
}

/** O transporte do desktop (uma sala do LiveKit por chamada) e o acesso ao vídeo dela. */
export function createDesktopCall(screen: ScreenSelector): DesktopCall {
  let current: LiveKitRoom | null = null;
  const transport = createRoomTransport(() => {
    current = createLiveKitRoom();
    return current;
  }, screen);
  return {
    transport,
    attachVideo: (identity, element) =>
      current?.attachVideo(identity, element) ?? (() => undefined),
  };
}

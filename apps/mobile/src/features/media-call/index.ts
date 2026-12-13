/**
 * Feature `media-call` (celular): a chamada de voz e vídeo. O `livekit-client` fica aqui dentro,
 * atrás de `CallTransport`; o resto do app só conhece o `createCallStore` (client-core).
 */
import { type CallTransport, createRoomTransport } from '@myrooms/client-core';
import { Platform } from 'react-native';
import { createMobileRoom, type MobileRoom } from './livekit-room';

export { CallPanel } from './call-panel';
export { CallScreen } from './call-screen';
export { bindCallService } from './call-service';
export { nativeCallService } from './native-call-service';

export interface MobileCall {
  transport: CallTransport;
  /** A câmera de um participante para o `VideoTrack`; `undefined` sem vídeo. */
  videoRef(identity: string, source: 'camera' | 'screen'): ReturnType<MobileRoom['videoRef']>;
}

/**
 * No Android o pedido do sistema (MediaProjection) é o seletor de tela: o app não escolhe fonte, então
 * o seletor é um passo vazio. No iOS não há tela (C8): sem seletor, `[tela]` não aparece.
 */
const ANDROID_SCREEN = {
  pick: () => Promise.resolve('sistema'),
  select: () => Promise.resolve(),
} as const;

/** O transporte do celular (uma sala do LiveKit por chamada); tela só no Android, sem áudio do sistema. */
export function createMobileCall(): MobileCall {
  let current: MobileRoom | null = null;
  const transport = createRoomTransport(
    () => {
      current = createMobileRoom();
      return current;
    },
    Platform.OS === 'android' ? ANDROID_SCREEN : undefined,
  );
  return { transport, videoRef: (identity, source) => current?.videoRef(identity, source) };
}

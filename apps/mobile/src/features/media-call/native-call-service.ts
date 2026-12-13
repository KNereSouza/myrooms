import { requireOptionalNativeModule } from 'expo';
import type { CallServicePort } from './call-service';

interface CallServiceModule {
  start(microphone: boolean, camera: boolean): Promise<void>;
  stop(): Promise<void>;
  addListener(event: 'onLeave', listener: () => void): { remove(): void };
}

/**
 * O serviço em primeiro plano do Android (módulo local `modules/call-service`). `null` onde não
 * existe (iOS: o áudio em segundo plano vem do `UIBackgroundModes`, item 74).
 */
export function nativeCallService(): CallServicePort | null {
  const native = requireOptionalNativeModule<CallServiceModule>('CallService');
  return native
    ? {
        start: ({ microphone, camera }) => native.start(microphone, camera),
        stop: () => native.stop(),
        onLeave: (callback) => {
          const subscription = native.addListener('onLeave', callback);
          return () => subscription.remove();
        },
      }
    : null;
}

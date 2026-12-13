import type { VideoTrack } from '@livekit/react-native';
import { VideoTrack as LiveKitVideoTrack } from '@livekit/react-native';
import { type AutoHide, CallIconButton, createAutoHide } from '@myrooms/ui-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import type { ComponentProps } from 'react';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TrackRef = ComponentProps<typeof VideoTrack>['trackRef'];

/** Tempo sem toque até os controles da tela cheia sumirem (item 87). */
const HIDE_AFTER_MS = 3000;

/**
 * A tela compartilhada em tela cheia, com o telefone **deitado** (itens 87 e 88): trava a paisagem
 * enquanto está aberta. Sem botões por padrão; um toque mostra a saída, que some sozinha após 3 s sem
 * toque. O voltar do Android sai da tela cheia, não da chamada.
 */
export function ScreenViewer({
  trackRef,
  title,
  onClose,
}: {
  trackRef: TrackRef;
  title: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [controls, setControls] = useState(false);
  const autoHide = useRef<AutoHide | null>(null);

  useEffect(() => {
    const hide = createAutoHide(HIDE_AFTER_MS, setControls);
    autoHide.current = hide;
    return () => hide.dispose();
  }, []);

  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(
      () => undefined,
    );
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => {
      back.remove();
      void ScreenOrientation.unlockAsync().catch(() => undefined);
    };
  }, [onClose]);

  return (
    <Pressable
      accessibilityLabel={`${title} em tela cheia. toque para mostrar os controles`}
      onPress={() => autoHide.current?.poke()}
      style={{ flex: 1, backgroundColor: 'black' }}
    >
      <LiveKitVideoTrack trackRef={trackRef} objectFit="contain" style={{ flex: 1 }} />
      {controls ? (
        <View style={{ position: 'absolute', top: insets.top + 8, left: insets.left + 8 }}>
          <CallIconButton
            icon="close"
            label="sair da tela cheia"
            hint="volta para a chamada"
            onPress={onClose}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

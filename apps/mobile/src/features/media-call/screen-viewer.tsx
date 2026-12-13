import { VideoTrack } from '@livekit/react-native';
import { Button, TOUCH_TARGET } from '@myrooms/ui-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import type { ComponentProps } from 'react';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TrackRef = ComponentProps<typeof VideoTrack>['trackRef'];

/**
 * A tela compartilhada em tela cheia, com o telefone **deitado**: trava a orientação em paisagem
 * enquanto está aberta e a solta ao sair (o app volta a girar conforme o aparelho).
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

  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(
      () => undefined,
    );
    return () => {
      void ScreenOrientation.unlockAsync().catch(() => undefined);
    };
  }, []);

  return (
    <View accessibilityLabel={title} style={{ flex: 1, backgroundColor: 'black' }}>
      <VideoTrack trackRef={trackRef} objectFit="contain" style={{ flex: 1 }} />
      <View style={{ position: 'absolute', top: insets.top + 8, left: insets.left + 8 }}>
        <Button
          label="sair da tela cheia"
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={onClose}
        />
      </View>
    </View>
  );
}

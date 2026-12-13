import { VideoTrack } from '@livekit/react-native';
import { callTiles, fitSquares, needsSystemSettings } from '@myrooms/client-core';
import {
  Button,
  CallBar,
  CallIconButton,
  CallStatus,
  ParticipantGrid,
  type ParticipantItem,
  SCREEN_GUTTER,
  spacing,
  TOUCH_TARGET,
} from '@myrooms/ui-native';
import type { ComponentProps } from 'react';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { ScreenViewer } from './screen-viewer';

type TrackRef = ComponentProps<typeof VideoTrack>['trackRef'];

const GAP = spacing[3];

/**
 * A tela da chamada no celular (itens 86 a 90): tudo é da chamada. Quadrados 1:1 centralizados; a
 * tela compartilhada vira o palco, com um ícone que a abre em tela cheia com o telefone deitado.
 * Controles em ícones embaixo e o balão abre a conversa.
 */
export function CallScreen({ roomId, onChat }: { roomId: string; onChat: () => void }) {
  const { call, videoRef } = useServices();
  const state = useStore(call);
  const insets = useSafeAreaInsets();
  const [watching, setWatching] = useState<string | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const stopWatching = useCallback(() => setWatching(null), []);
  const live = state.status === 'connected' || state.status === 'reconnecting';
  const { tiles, featuredKey } = callTiles(state.participants);

  const items: ParticipantItem[] = tiles.map((tile) => {
    const ref = tile.hasVideo ? (videoRef(tile.participantId, tile.source) as TrackRef) : undefined;
    return {
      id: tile.key,
      name: tile.name,
      self: tile.self && tile.source === 'camera',
      statusText: tile.statusText,
      speaking: tile.speaking,
      muted: tile.muted,
      keyless: tile.keyless,
      media: ref ? (
        <VideoTrack
          trackRef={ref}
          objectFit={tile.source === 'screen' ? 'contain' : 'cover'}
          style={{ width: '100%', height: '100%' }}
        />
      ) : undefined,
    };
  });
  const { side } = fitSquares(items.length, area.width, area.height, GAP);

  const watched = watching ? tiles.find((t) => t.key === watching) : undefined;
  const watchedRef = watched ? (videoRef(watched.participantId, 'screen') as TrackRef) : undefined;
  if (watched && watchedRef) {
    return <ScreenViewer trackRef={watchedRef} title={watched.name} onClose={stopWatching} />;
  }

  return (
    <View
      style={{
        flex: 1,
        gap: spacing[3],
        paddingHorizontal: SCREEN_GUTTER,
        paddingTop: insets.top + spacing[3],
        paddingBottom: insets.bottom + spacing[3],
      }}
    >
      <CallStatus
        status={state.status === 'idle' ? 'ended' : state.status}
        message={state.message}
        notice={state.notice}
      />
      <View style={{ flex: 1 }} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {live ? (
          <ParticipantGrid participants={items} featuredId={featuredKey} tileSize={side} />
        ) : null}
        {featuredKey && live ? (
          <View style={{ position: 'absolute', top: spacing[2], right: spacing[2] }}>
            <CallIconButton
              icon="expand"
              label="tela cheia"
              hint="assistir a tela compartilhada com o telefone deitado"
              onPress={() => setWatching(featuredKey)}
            />
          </View>
        ) : null}
      </View>
      {needsSystemSettings(state.notice) ? (
        <Button
          label="abrir ajustes"
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
      <CallBar
        status={state.status === 'idle' ? 'ended' : state.status}
        microphone={state.microphone}
        camera={state.camera}
        screen={state.screen}
        screenSupported={state.screenSupported}
        canRejoin={state.canRejoin}
        onChat={onChat}
        onMicrophone={() => void state.toggleMicrophone()}
        onCamera={() => void state.toggleCamera()}
        onScreen={() => void state.toggleScreen()}
        onLeave={() => void state.leave()}
        onRejoin={() => void state.join(roomId)}
        onClose={() => state.dismiss()}
      />
    </View>
  );
}

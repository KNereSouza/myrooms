import { VideoTrack } from '@livekit/react-native';
import { callTiles, needsSystemSettings } from '@myrooms/client-core';
import {
  Button,
  CallBar,
  ParticipantGrid,
  type ParticipantItem,
  SCREEN_GUTTER,
  spacing,
  TOUCH_TARGET,
} from '@myrooms/ui-native';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { ScreenViewer } from './screen-viewer';

type TrackRef = ComponentProps<typeof VideoTrack>['trackRef'];

/**
 * A tela da chamada no celular (como a do Discord): a grade de quadros ocupa a tela, os controles
 * ficam embaixo e `[conversa]` abre a conversa. A tela compartilhada tem `[assistir]`, que a abre
 * em tela cheia com o telefone deitado.
 */
export function CallScreen({ roomId, onChat }: { roomId: string; onChat: () => void }) {
  const { call, videoRef } = useServices();
  const state = useStore(call);
  const insets = useSafeAreaInsets();
  const [watching, setWatching] = useState<string | null>(null);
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

  const watched = watching ? tiles.find((t) => t.key === watching) : undefined;
  const watchedRef = watched ? (videoRef(watched.participantId, 'screen') as TrackRef) : undefined;
  if (watched && watchedRef) {
    return (
      <ScreenViewer trackRef={watchedRef} title={watched.name} onClose={() => setWatching(null)} />
    );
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
      <View style={{ flex: 1 }}>
        {live ? <ParticipantGrid participants={items} featuredId={featuredKey} fill /> : null}
      </View>
      {featuredKey && live ? (
        <Button
          label="assistir a tela"
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={() => setWatching(featuredKey)}
        />
      ) : null}
      <CallBar
        status={state.status === 'idle' ? 'ended' : state.status}
        message={state.message}
        notice={state.notice}
        microphone={state.microphone}
        camera={state.camera}
        screen={state.screen}
        screenSupported={state.screenSupported}
        canRejoin={state.canRejoin}
        onMicrophone={() => void state.toggleMicrophone()}
        onCamera={() => void state.toggleCamera()}
        onScreen={() => void state.toggleScreen()}
        onLeave={() => void state.leave()}
        onRejoin={() => void state.join(roomId)}
      />
      {needsSystemSettings(state.notice) ? (
        <Button
          label="abrir ajustes"
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing[3] }}>
        <Button
          label="conversa"
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={onChat}
        />
        {state.status === 'ended' ? (
          <Button
            label="fechar"
            style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
            onPress={() => state.dismiss()}
          />
        ) : null}
      </View>
    </View>
  );
}

import { VideoTrack } from '@livekit/react-native';
import { activeLabel, needsSystemSettings, participantStatus } from '@myrooms/client-core';
import {
  Button,
  CallBanner,
  CallBar,
  ParticipantGrid,
  type ParticipantItem,
  spacing,
  TOUCH_TARGET,
} from '@myrooms/ui-native';
import type { ComponentProps } from 'react';
import { Linking, View } from 'react-native';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';

const IN_CALL = ['connecting', 'connected', 'reconnecting'];

type TrackRef = ComponentProps<typeof VideoTrack>['trackRef'];

/** A câmera de um participante (o vídeo é do app; o grid só o recebe por `media`). */
function Video({ trackRef }: { trackRef: TrackRef }) {
  return <VideoTrack trackRef={trackRef} style={{ width: '100%', aspectRatio: 16 / 9 }} />;
}

/**
 * A chamada de uma sala, no topo da conversa: a barra e a grade quando estou nela, a faixa
 * `em chamada · nomes` quando outros estão, ou `[chamar]` quando ninguém está.
 */
export function CallPanel({ roomId }: { roomId: string }) {
  const { call, chat, selfId, videoRef } = useServices();
  const state = useStore(call);
  const members = useStore(chat, (s) => s.views[roomId]?.detail?.members);
  const nameOf = (id: string) => members?.find((m) => m.id === id)?.name ?? 'alguém';
  const here = state.roomId === roomId && state.status !== 'idle';
  const busy = IN_CALL.includes(state.status);
  const settings = needsSystemSettings(state.notice) ? (
    <Button label="abrir ajustes" onPress={() => void Linking.openSettings()} />
  ) : null;

  if (here) {
    const items: ParticipantItem[] = state.participants.map((p) => {
      const ref = p.camera ? (videoRef(p.id) as TrackRef) : undefined;
      return {
        id: p.id,
        name: p.name,
        self: p.self,
        statusText: participantStatus(p),
        speaking: p.speaking,
        keyless: p.keyless,
        media: ref ? <Video trackRef={ref} /> : undefined,
      };
    });
    return (
      <View style={{ gap: spacing[3], paddingBottom: spacing[3] }}>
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
        {settings}
        {state.status === 'connected' || state.status === 'reconnecting' ? (
          <ParticipantGrid participants={items} />
        ) : null}
      </View>
    );
  }

  const label = activeLabel(state.active[roomId], nameOf);
  return (
    <View style={{ gap: spacing[2], paddingBottom: spacing[3] }}>
      {label ? (
        <CallBanner label={label} disabled={busy} onJoin={() => void state.join(roomId)} />
      ) : (
        <Button
          label="chamar"
          disabled={busy || selfId === ''}
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={() => void state.join(roomId)}
        />
      )}
      {settings}
    </View>
  );
}

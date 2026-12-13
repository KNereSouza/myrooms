import { activeLabel, participantStatus } from '@myrooms/client-core';
import {
  Button,
  CallBanner,
  CallBar,
  ParticipantGrid,
  type ParticipantItem,
  ScreenSourcePicker,
} from '@myrooms/ui';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { ParticipantVideo } from './participant-video';

const IN_CALL = ['connecting', 'connected', 'reconnecting'];

/**
 * A chamada de uma sala, no topo da conversa: a barra e a grade quando estou nela, a faixa
 * `em chamada · nomes` quando outros estão, ou `[chamar]` quando ninguém está.
 */
export function CallPanel({ roomId }: { roomId: string }) {
  const { call, chat, screenPicker, selfId } = useServices();
  const state = useStore(call);
  const picker = useStore(screenPicker);
  const members = useStore(chat, (s) => s.views[roomId]?.detail?.members);
  const nameOf = (id: string) => members?.find((m) => m.id === id)?.name ?? 'alguém';
  const here = state.roomId === roomId && state.status !== 'idle';
  const busy = IN_CALL.includes(state.status);

  if (here) {
    const items: ParticipantItem[] = state.participants.map((p) => ({
      id: p.id,
      name: p.name,
      self: p.self,
      statusText: participantStatus(p),
      speaking: p.speaking,
      keyless: p.keyless,
      media:
        p.camera || p.screen ? (
          <ParticipantVideo identity={p.id} label={`vídeo de ${p.name}`} />
        ) : undefined,
    }));
    const sharing = state.participants.find((p) => p.screen);
    return (
      <div className="flex flex-col gap-3 pb-3">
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
        {state.status === 'connected' || state.status === 'reconnecting' ? (
          <ParticipantGrid participants={items} featuredId={sharing?.id} />
        ) : null}
        <ScreenSourcePicker
          open={picker.open}
          sources={picker.sources}
          loading={picker.loading}
          onPick={picker.pick}
          onCancel={picker.cancel}
        />
      </div>
    );
  }

  const label = activeLabel(state.active[roomId], nameOf);
  return (
    <div className="flex flex-col gap-2 pb-3">
      {label ? (
        <CallBanner label={label} disabled={busy} onJoin={() => void state.join(roomId)} />
      ) : (
        <div>
          <Button
            size="sm"
            disabled={busy || selfId === ''}
            onClick={() => void state.join(roomId)}
          >
            chamar
          </Button>
        </div>
      )}
      {state.notice ? <p className="m-0 text-xs text-muted">{state.notice}</p> : null}
    </div>
  );
}

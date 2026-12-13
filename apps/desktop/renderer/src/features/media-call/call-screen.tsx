import { callTiles } from '@myrooms/client-core';
import {
  Button,
  CallBar,
  ParticipantGrid,
  type ParticipantItem,
  ScreenSourcePicker,
} from '@myrooms/ui';
import { type ReactNode, useState } from 'react';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { ParticipantVideo } from './participant-video';

/**
 * A tela da chamada (como a do Discord): a grade de quadros ocupa a janela, os controles ficam
 * embaixo e a conversa abre num painel ao lado (`[conversa]`). A tela compartilhada ganha o palco.
 */
export function CallScreen({ roomId, chat }: { roomId: string; chat: ReactNode }) {
  const { call, screenPicker } = useServices();
  const state = useStore(call);
  const picker = useStore(screenPicker);
  const [chatOpen, setChatOpen] = useState(false);
  const live = state.status === 'connected' || state.status === 'reconnecting';
  const { tiles, featuredKey } = callTiles(state.participants);
  const items: ParticipantItem[] = tiles.map((tile) => ({
    id: tile.key,
    name: tile.name,
    self: tile.self && tile.source === 'camera',
    statusText: tile.statusText,
    speaking: tile.speaking,
    keyless: tile.keyless,
    media: tile.hasVideo ? (
      <ParticipantVideo
        identity={tile.participantId}
        source={tile.source}
        label={`vídeo de ${tile.name}`}
      />
    ) : undefined,
  }));

  return (
    <div className="flex h-full min-h-0 gap-3">
      <section aria-label="chamada" className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="min-h-0 flex-1">
          {live ? <ParticipantGrid participants={items} featuredId={featuredKey} fill /> : null}
        </div>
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
        <div className="flex gap-2">
          <Button size="sm" aria-pressed={chatOpen} onClick={() => setChatOpen((open) => !open)}>
            {chatOpen ? 'esconder a conversa' : 'conversa'}
          </Button>
          {state.status === 'ended' ? (
            <Button size="sm" onClick={() => state.dismiss()}>
              fechar
            </Button>
          ) : null}
        </div>
      </section>
      {chatOpen ? (
        <aside aria-label="conversa" className="flex w-96 shrink-0 flex-col overflow-hidden">
          {chat}
        </aside>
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

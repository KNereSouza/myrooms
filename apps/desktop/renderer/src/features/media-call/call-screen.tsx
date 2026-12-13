import { callTiles, fitSquares } from '@myrooms/client-core';
import {
  CallBar,
  CallStatus,
  ParticipantGrid,
  type ParticipantItem,
  ScreenSourcePicker,
} from '@myrooms/ui';
import { type ReactNode, useState } from 'react';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { ParticipantVideo } from './participant-video';
import { useElementSize } from './use-element-size';

const GAP = 12;

/**
 * A tela da chamada (itens 77 a 91): a janela inteira é da chamada. Os quadros são quadrados 1:1
 * centralizados; a tela compartilhada vira o palco. Os controles são ícones numa barra embaixo e a
 * conversa abre num painel ao lado (`conversa`). O estado em texto fica no topo.
 */
export function CallScreen({
  roomId,
  chat,
  onBack,
}: {
  roomId: string;
  chat: ReactNode;
  onBack: () => void;
}) {
  const { call, screenPicker } = useServices();
  const state = useStore(call);
  const picker = useStore(screenPicker);
  const [chatOpen, setChatOpen] = useState(false);
  const [areaRef, area] = useElementSize<HTMLDivElement>();
  const live = state.status === 'connected' || state.status === 'reconnecting';
  const { tiles, featuredKey } = callTiles(state.participants);
  const items: ParticipantItem[] = tiles.map((tile) => ({
    id: tile.key,
    name: tile.name,
    self: tile.self && tile.source === 'camera',
    statusText: tile.statusText,
    speaking: tile.speaking,
    muted: tile.muted,
    keyless: tile.keyless,
    media: tile.hasVideo ? (
      <ParticipantVideo
        identity={tile.participantId}
        source={tile.source}
        label={`vídeo de ${tile.name}`}
      />
    ) : undefined,
  }));
  const { side } = fitSquares(items.length, area.width, area.height, GAP);

  return (
    <div className="flex h-screen flex-col gap-3 p-4">
      <CallStatus
        status={state.status === 'idle' ? 'ended' : state.status}
        message={state.message}
        notice={state.notice}
      />
      <div className="flex min-h-0 flex-1 gap-3">
        <div ref={areaRef} className="min-h-0 min-w-0 flex-1">
          {live ? (
            <ParticipantGrid participants={items} featuredId={featuredKey} tileSize={side} />
          ) : null}
        </div>
        {chatOpen ? (
          <aside aria-label="conversa" className="flex w-96 shrink-0 flex-col overflow-hidden">
            {chat}
          </aside>
        ) : null}
      </div>
      <CallBar
        status={state.status === 'idle' ? 'ended' : state.status}
        microphone={state.microphone}
        camera={state.camera}
        screen={state.screen}
        screenSupported={state.screenSupported}
        canRejoin={state.canRejoin}
        chatOpen={chatOpen}
        onMicrophone={() => void state.toggleMicrophone()}
        onCamera={() => void state.toggleCamera()}
        onScreen={() => void state.toggleScreen()}
        onLeave={() => void state.leave()}
        onRejoin={() => void state.join(roomId)}
        onChat={() => setChatOpen((open) => !open)}
        onBack={onBack}
        onClose={() => state.dismiss()}
      />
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

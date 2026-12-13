import { useState } from 'react';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { CallScreen } from '../media-call/index';
import { ChatScreen } from './chat-screen';

/**
 * A sala aberta: a conversa, ou a **tela da chamada** quando você está em chamada nesta sala
 * (`[conversa]` abre a conversa e o voltar dela leva de volta à chamada).
 */
export function RoomRoute({ roomId, onBack }: { roomId: string; onBack: () => void }) {
  const { call } = useServices();
  const inCall = useStore(call, (s) => s.roomId === roomId && s.status !== 'idle');
  const [chatOpen, setChatOpen] = useState(false);
  if (inCall && !chatOpen) {
    return <CallScreen roomId={roomId} onChat={() => setChatOpen(true)} />;
  }
  return <ChatScreen roomId={roomId} onBack={inCall ? () => setChatOpen(false) : onBack} />;
}

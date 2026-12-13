import { useParams } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { CallScreen } from '../media-call/index';
import { ChatScreen } from './chat-screen';

/**
 * A sala aberta (`/salas/:roomId`): a conversa, ou a **tela da chamada** (com a conversa num painel
 * ao lado) quando você está em chamada nesta sala.
 */
export function RoomRoute() {
  const { roomId = '' } = useParams();
  const { call } = useServices();
  const inCall = useStore(call, (s) => s.roomId === roomId && s.status !== 'idle');
  return inCall ? <CallScreen roomId={roomId} chat={<ChatScreen />} /> : <ChatScreen />;
}

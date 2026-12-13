import { Backdrop } from '@myrooms/ui';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { callScreenRedirect, roomPath } from './call-path';
import { CallScreen } from './call-screen';

/**
 * `#/chamada/:roomId`: a tela da chamada, fora da casca do app. Quem não está na chamada desta sala
 * (saiu, ou a abriu à mão) volta para a conversa. `chat` é a conversa do painel lateral.
 */
export function CallRoute({ chat }: { chat: React.ReactNode }) {
  const { roomId = '' } = useParams();
  const { call } = useServices();
  const navigate = useNavigate();
  const redirect = useStore(call, (s) => callScreenRedirect(s, roomId));
  if (redirect) {
    return <Navigate to={redirect} replace />;
  }
  return (
    <>
      <Backdrop variant="dots" position="fixed" />
      <CallScreen roomId={roomId} chat={chat} onBack={() => void navigate(roomPath(roomId))} />
    </>
  );
}

import { activeLabel } from '@myrooms/client-core';
import { Button, CallBanner } from '@myrooms/ui';
import { useNavigate } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { callPath } from './call-path';

const IN_CALL = ['connecting', 'connected', 'reconnecting'];

/**
 * A chamada vista da conversa: `[chamar]` ou a faixa `em chamada · nomes` com `[entrar]`; entrar abre
 * a tela da chamada (`#/chamada/:id`). Quem já está na chamada desta sala vê `[abrir a chamada]`.
 */
export function CallPanel({ roomId }: { roomId: string }) {
  const { call, chat, selfId } = useServices();
  const state = useStore(call);
  const navigate = useNavigate();
  const members = useStore(chat, (s) => s.views[roomId]?.detail?.members);
  const nameOf = (id: string) => members?.find((m) => m.id === id)?.name ?? 'alguém';
  const open = () => void navigate(callPath(roomId));
  const join = () => {
    void state.join(roomId);
    open();
  };
  if (state.roomId === roomId && state.status !== 'idle') {
    return (
      <div className="flex items-center gap-3 pb-3">
        <p className="m-0 text-sm">&gt; em chamada</p>
        <Button size="sm" onClick={open}>
          abrir a chamada
        </Button>
      </div>
    );
  }
  const busy = IN_CALL.includes(state.status);
  const label = activeLabel(state.active[roomId], nameOf);
  return (
    <div className="flex flex-col gap-2 pb-3">
      {label ? (
        <CallBanner label={label} disabled={busy} onJoin={join} />
      ) : (
        <div>
          <Button size="sm" disabled={busy || selfId === ''} onClick={join}>
            chamar
          </Button>
        </div>
      )}
      {state.notice ? <p className="m-0 text-xs text-muted">{state.notice}</p> : null}
    </div>
  );
}

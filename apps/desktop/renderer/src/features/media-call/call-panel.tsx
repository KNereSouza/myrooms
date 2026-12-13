import { activeLabel } from '@myrooms/client-core';
import { Button, CallBanner } from '@myrooms/ui';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';

const IN_CALL = ['connecting', 'connected', 'reconnecting'];

/**
 * A chamada vista da conversa: a faixa `em chamada · nomes` com `[entrar]` quando outros estão, ou
 * `[chamar]` quando ninguém está. Quem já está na chamada nesta sala vê a tela de chamada
 * (`CallScreen`), não isto.
 */
export function CallPanel({ roomId }: { roomId: string }) {
  const { call, chat, selfId } = useServices();
  const state = useStore(call);
  const members = useStore(chat, (s) => s.views[roomId]?.detail?.members);
  const nameOf = (id: string) => members?.find((m) => m.id === id)?.name ?? 'alguém';
  const here = state.roomId === roomId && state.status !== 'idle';
  if (here) {
    return null;
  }
  const busy = IN_CALL.includes(state.status);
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

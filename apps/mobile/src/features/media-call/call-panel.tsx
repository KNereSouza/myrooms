import { activeLabel, needsSystemSettings } from '@myrooms/client-core';
import { Button, CallBanner, spacing, TerminalLine, TOUCH_TARGET } from '@myrooms/ui-native';
import { Linking, View } from 'react-native';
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
  if (state.roomId === roomId && state.status !== 'idle') {
    return null;
  }
  const busy = IN_CALL.includes(state.status);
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
      {state.notice ? <TerminalLine typing={false}>{state.notice}</TerminalLine> : null}
      {needsSystemSettings(state.notice) ? (
        <Button
          label="abrir ajustes"
          style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
    </View>
  );
}

import {
  canManageMembers,
  chatSubtitle,
  memberCandidates,
  memberRows,
  messageRows,
  resolveMembers,
  roomTitle,
  typingText,
} from '@myrooms/client-core';
import { friendsView, GROUP_MEMBERS } from '@myrooms/shared-types';
import {
  ChatPanel,
  messageTime,
  RoomMembersPanel,
  SCREEN_GUTTER,
  spacing,
} from '@myrooms/ui-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { Screen } from '../../app/screen';
import { useServices } from '../../shared/services/index';

/** Uma conversa aberta: abre a sala ao entrar e a solta ao sair; `membros` troca para o gerenciamento. */
export function ChatScreen({ roomId, onBack }: { roomId: string; onBack: () => void }) {
  const { chat, friends, selfId } = useServices();
  const state = useStore(chat);
  const friendsState = useStore(friends, (s) => s.friends);
  const [showMembers, setShowMembers] = useState(false);
  const hadView = useRef(false);
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  const presence = useMemo(
    () => new Map(friendsView(friendsState).map((f) => [f.user.id, f.presence])),
    [friendsState],
  );

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    void chat.getState().openRoom(roomId);
    return () => chat.getState().closeRoom();
  }, [chat, roomId]);

  const view = state.views[roomId];
  const detail = view?.detail;

  // A sala sumiu (excluída pelo admin, ou você foi removido): volta para a lista.
  useEffect(() => {
    if (view) {
      hadView.current = true;
    } else if (hadView.current) {
      hadView.current = false;
      onBack();
    }
  }, [view, onBack]);
  const actions = chat.getState();
  const people = friendsState.list.friends.map((f) => f.user);

  if (showMembers && detail?.type === 'group') {
    return (
      <Screen>
        <RoomMembersPanel
          members={memberRows(detail)}
          candidates={memberCandidates(people, detail)}
          canManage={canManageMembers(detail, selfId)}
          minMembers={GROUP_MEMBERS.min}
          onChange={(ids) => actions.changeMembers(roomId, resolveMembers(ids, detail, people))}
          onDelete={() => actions.removeRoom(roomId)}
          onBack={() => setShowMembers(false)}
        />
      </Screen>
    );
  }

  return (
    // Raiz da tela (sem padding por fora): o `padding` empurra o compositor para cima do teclado nos
    // dois sistemas (no Android com borda a borda o sistema não redimensiona a janela). O espaço da
    // barra inferior só vale com o teclado fechado. Os paddings ficam na View de dentro: o
    // `KeyboardAvoidingView` sobrescreve o próprio `paddingBottom` com a altura do teclado.
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View
        style={{
          flex: 1,
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: insets.top + spacing[4],
          paddingBottom: (keyboard ? 0 : insets.bottom) + spacing[3],
        }}
      >
        <ChatPanel
          title={detail ? roomTitle(detail, selfId) : 'sala'}
          subtitle={detail ? chatSubtitle(detail, selfId, (id) => presence.get(id)) : undefined}
          state={view?.load ?? 'loading'}
          errorText={view?.error ?? undefined}
          onReload={() => void actions.openRoom(roomId)}
          onBack={onBack}
          onMembers={detail?.type === 'group' ? () => setShowMembers(true) : undefined}
          list={{
            messages: view
              ? messageRows(view, selfId).map((m) => ({ ...m, time: messageTime(m.createdAt) }))
              : [],
            hasMore: view?.nextBefore != null,
            loadingOlder: view?.loadingOlder ?? false,
            onLoadOlder: () => void actions.loadOlder(roomId),
            onRetry: (id) => void actions.retry(roomId, id),
            typing: view ? typingText(view, selfId) : null,
          }}
          composer={{
            onSend: (text) => actions.send(roomId, text),
            onTyping: () => actions.typing(roomId),
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

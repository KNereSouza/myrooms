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
import { friendsView } from '@myrooms/shared-types';
import {
  ChatPanel,
  messageTime,
  RoomMembersPanel,
  SCREEN_GUTTER,
  spacing,
} from '@myrooms/ui-native';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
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
  const insets = useSafeAreaInsets();
  const presence = useMemo(
    () => new Map(friendsView(friendsState).map((f) => [f.user.id, f.presence])),
    [friendsState],
  );

  useEffect(() => {
    void chat.getState().openRoom(roomId);
    return () => chat.getState().closeRoom();
  }, [chat, roomId]);

  const view = state.views[roomId];
  const detail = view?.detail;
  const actions = chat.getState();
  const people = friendsState.list.friends.map((f) => f.user);

  if (showMembers && detail?.type === 'group') {
    return (
      <Screen>
        <RoomMembersPanel
          members={memberRows(detail)}
          candidates={memberCandidates(people, detail)}
          canManage={canManageMembers(detail, selfId)}
          onChange={(ids) => actions.changeMembers(roomId, resolveMembers(ids, detail, people))}
          onBack={() => setShowMembers(false)}
        />
      </Screen>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        paddingHorizontal: SCREEN_GUTTER,
        paddingTop: insets.top + spacing[4],
        paddingBottom: insets.bottom + spacing[3],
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
  );
}

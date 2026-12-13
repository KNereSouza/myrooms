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
  Dialog,
  Loading,
  messageTime,
  RoomMembersPanel,
  TerminalLine,
} from '@myrooms/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';
import { CallPanel } from '../media-call/index';

/** Uma conversa aberta (`/salas/:roomId`): abre a sala ao entrar e a solta ao sair. */
export function ChatScreen() {
  const { roomId = '' } = useParams();
  const { chat, friends, selfId } = useServices();
  const state = useStore(chat);
  const friendsState = useStore(friends, (s) => s.friends);
  const [membersOpen, setMembersOpen] = useState(false);
  /** Falha ao salvar o arquivo baixado (o download em si mostra os próprios erros no cartão). */
  const [saveError, setSaveError] = useState<string | null>(null);
  const navigate = useNavigate();
  const hadView = useRef(false);
  const presence = useMemo(
    () => new Map(friendsView(friendsState).map((f) => [f.user.id, f.presence])),
    [friendsState],
  );

  useEffect(() => {
    void chat.getState().openRoom(roomId);
    setMembersOpen(false);
    setSaveError(null);
    return () => chat.getState().closeRoom();
  }, [chat, roomId]);

  const view = state.views[roomId];

  // A sala sumiu (excluída pelo admin, ou você foi removido): volta para a lista.
  useEffect(() => {
    if (view) {
      hadView.current = true;
    } else if (hadView.current) {
      hadView.current = false;
      void navigate('/salas', { replace: true });
    }
  }, [view, navigate]);

  if (!view) {
    return <Loading label="abrindo a sala" />;
  }
  const detail = view.detail;
  const presenceOf = (id: string) => presence.get(id);
  const people = friendsState.list.friends.map((f) => f.user);
  const manage = detail ? canManageMembers(detail, selfId) : false;
  const actions = chat.getState();

  /** Baixa, decifra e abre o diálogo do sistema; os bytes só existem aqui até serem gravados. */
  const download = async (messageId: string) => {
    setSaveError(null);
    const result = await actions.download(roomId, messageId);
    if (result.ok) {
      const saved = await window.myrooms.files.save({
        name: result.file.name,
        bytes: result.file.bytes,
      });
      setSaveError(saved === 'failed' ? 'não foi possível salvar o arquivo.' : null);
    }
  };

  return (
    <>
      {view.load === 'ready' ? <CallPanel roomId={roomId} /> : null}
      <ChatPanel
        title={detail ? roomTitle(detail, selfId) : 'sala'}
        subtitle={detail ? chatSubtitle(detail, selfId, presenceOf) : undefined}
        state={view.load}
        errorText={view.error ?? undefined}
        onReload={() => void actions.openRoom(roomId)}
        onMembers={detail?.type === 'group' ? () => setMembersOpen(true) : undefined}
        list={{
          messages: messageRows(view, selfId).map((m) => ({
            ...m,
            time: messageTime(m.createdAt),
          })),
          hasMore: view.nextBefore !== null,
          loadingOlder: view.loadingOlder,
          onLoadOlder: () => void actions.loadOlder(roomId),
          onRetry: (id) => void actions.retry(roomId, id),
          onDownload: (id) => void download(id),
          typing: typingText(view, selfId),
        }}
        composer={{
          canAttach: true,
          onSend: async (text, file) =>
            file
              ? actions.attach(
                  roomId,
                  {
                    name: file.name,
                    mime: file.type,
                    bytes: new Uint8Array(await file.arrayBuffer()),
                  },
                  text,
                )
              : actions.send(roomId, text),
          onTyping: () => actions.typing(roomId),
        }}
      />
      {saveError ? (
        <TerminalLine tone="danger" role="alert">
          {saveError}
        </TerminalLine>
      ) : null}
      {detail?.type === 'group' ? (
        <Dialog open={membersOpen} onClose={() => setMembersOpen(false)} title="membros da sala">
          <RoomMembersPanel
            members={memberRows(detail)}
            candidates={memberCandidates(people, detail)}
            canManage={manage}
            minMembers={GROUP_MEMBERS.min}
            onChange={(ids) => actions.changeMembers(roomId, resolveMembers(ids, detail, people))}
            onDelete={() => actions.removeRoom(roomId)}
          />
        </Dialog>
      ) : null}
    </>
  );
}

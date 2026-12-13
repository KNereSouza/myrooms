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
  fileSizeLabel,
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
import { CallPanel } from '../media-call/index';
import { chooseFile, loadOutgoing, type PickedFile, shareDownload } from './attachment-files';
import { nativeFilePorts } from './native-file-ports';

/** Uma conversa aberta: abre a sala ao entrar e a solta ao sair; `membros` troca para o gerenciamento. */
export function ChatScreen({ roomId, onBack }: { roomId: string; onBack: () => void }) {
  const { chat, friends, selfId } = useServices();
  const state = useStore(chat);
  const friendsState = useStore(friends, (s) => s.friends);
  const [showMembers, setShowMembers] = useState(false);
  /** O arquivo escolhido (já na cache do app), esperando o envio; o erro é do seletor ou da folha. */
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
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

  // Sair da conversa (ou do app) com um arquivo escolhido e não enviado: some a cópia do cache.
  const pickedRef = useRef<PickedFile | null>(null);
  pickedRef.current = picked;
  useEffect(
    () => () => {
      if (pickedRef.current) {
        void nativeFilePorts.remove(pickedRef.current.uri).catch(() => undefined);
      }
    },
    [],
  );

  const chooseAttachment = async () => {
    const { file, error } = await chooseFile(nativeFilePorts);
    setFileError(error);
    if (file) {
      if (picked) {
        void nativeFilePorts.remove(picked.uri).catch(() => undefined);
      }
      setPicked(file);
    }
  };

  const removeAttachment = () => {
    if (picked) {
      void nativeFilePorts.remove(picked.uri).catch(() => undefined);
    }
    setPicked(null);
    setFileError(null);
  };

  /** Com arquivo escolhido, envia texto + anexo; o arquivo sai da cache ao ser lido. */
  const send = async (text: string): Promise<string | null> => {
    if (!picked) {
      return actions.send(roomId, text);
    }
    const file = await loadOutgoing(nativeFilePorts, picked);
    setPicked(null);
    if (!file) {
      return 'não deu para ler o arquivo. escolha de novo.';
    }
    return actions.attach(roomId, file, text);
  };

  /** Baixa, decifra e abre a folha de compartilhar; o arquivo em claro é apagado do cache depois. */
  const download = async (messageId: string) => {
    setFileError(null);
    const result = await actions.download(roomId, messageId);
    if (result.ok && (await shareDownload(nativeFilePorts, result.file)) === 'failed') {
      setFileError('não deu para abrir o arquivo baixado.');
    }
  };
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
        {view?.load === 'ready' ? <CallPanel roomId={roomId} /> : null}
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
            onDownload: (id) => void download(id),
            typing: view ? typingText(view, selfId) : null,
          }}
          composer={{
            onSend: send,
            onAttach: () => void chooseAttachment(),
            attachment: picked
              ? { name: picked.name, sizeLabel: fileSizeLabel(picked.size) }
              : null,
            onRemoveAttachment: removeAttachment,
            attachmentError: fileError,
            onTyping: () => actions.typing(roomId),
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

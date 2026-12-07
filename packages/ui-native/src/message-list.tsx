import { useEffect, useRef } from 'react';
import { AccessibilityInfo, FlatList, View } from 'react-native';
import { Button } from './button';
import { Loading } from './loading';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { spacing, usePalette } from './theme';

export type MessageState = 'sending' | 'sent' | 'failed';

export interface MessageItem {
  id: string;
  senderName: string;
  mine: boolean;
  text: string;
  /** Hora já formatada (`09:05`). */
  time: string;
  status: MessageState;
  unreadable?: boolean | undefined;
  /** Só em `failed`: o motivo, na voz da marca. */
  error?: string | undefined;
}

export interface MessageListProps {
  /** Em ordem de envio (a mais antiga primeiro). */
  messages: MessageItem[];
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (id: string) => void;
  /** "Bia está digitando...", já pronto; `null` quando ninguém digita. */
  typing?: string | null | undefined;
}

function Bubble({ message, onRetry }: { message: MessageItem; onRetry: (id: string) => void }) {
  const palette = usePalette();
  const who = message.mine ? 'você' : message.senderName;
  return (
    <View
      accessible
      accessibilityLabel={`${who}, ${message.time}: ${message.text}${message.status === 'sending' ? ', enviando' : ''}${message.status === 'failed' ? ', falhou' : ''}`}
      style={{
        alignItems: message.mine ? 'flex-end' : 'flex-start',
        gap: spacing[1],
        marginVertical: spacing[2],
      }}
    >
      <MonoText size="xs" tone="muted">
        <MonoText size="xs" tone={message.mine ? 'fg' : 'muted'} bold={message.mine}>
          {who}
        </MonoText>
        {` · ${message.time}`}
      </MonoText>
      <View
        style={{
          maxWidth: '88%',
          borderWidth: 1,
          borderColor: message.mine ? palette.fg : palette.border,
          paddingVertical: spacing[2],
          paddingHorizontal: spacing[3],
        }}
      >
        <MonoText tone={message.unreadable ? 'muted' : 'fg'}>{message.text}</MonoText>
      </View>
      {message.status === 'sending' ? (
        <MonoText size="xs" tone="muted">
          enviando...
        </MonoText>
      ) : null}
      {message.status === 'failed' ? (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[3] }}
        >
          <MonoText size="xs" tone="danger">
            [falhou]
          </MonoText>
          {message.error ? (
            <MonoText size="xs" tone="muted">
              {message.error}
            </MonoText>
          ) : null}
          <Button variant="link" label="tentar de novo" onPress={() => onRetry(message.id)} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Conversa (mobile): a lista é invertida (a mais nova embaixo; rolar para cima busca o histórico).
 * As próprias ficam à direita com o rótulo `você` e borda `fg`. Mensagem nova de outra pessoa é
 * anunciada para leitores de tela.
 */
export function MessageList({
  messages,
  hasMore,
  loadingOlder,
  onLoadOlder,
  onRetry,
  typing,
}: MessageListProps) {
  const last = messages.at(-1);
  const announced = useRef<string | null>(last?.id ?? null);
  useEffect(() => {
    if (last && last.id !== announced.current && !last.mine) {
      void AccessibilityInfo.announceForAccessibility(`${last.senderName}: ${last.text}`);
    }
    announced.current = last?.id ?? null;
  }, [last]);

  return (
    <View style={{ flex: 1, gap: spacing[2] }}>
      <FlatList
        inverted
        data={[...messages].reverse()}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => <Bubble message={item} onRetry={onRetry} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (hasMore && !loadingOlder) {
            onLoadOlder();
          }
        }}
        ListEmptyComponent={<TerminalLine>nenhuma mensagem ainda. diga oi.</TerminalLine>}
        ListFooterComponent={
          hasMore ? (
            <View style={{ alignItems: 'center', paddingVertical: spacing[3] }}>
              {loadingOlder ? (
                <Loading label="carregando mensagens" />
              ) : (
                <Button variant="link" label="carregar anteriores" onPress={onLoadOlder} />
              )}
            </View>
          ) : undefined
        }
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
      />
      <MonoText size="xs" tone="muted" accessibilityLiveRegion="polite" style={{ minHeight: 16 }}>
        {typing ?? ''}
      </MonoText>
    </View>
  );
}

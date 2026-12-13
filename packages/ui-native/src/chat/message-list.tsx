import { useEffect, useRef } from 'react';
import { AccessibilityInfo, FlatList, View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { AttachmentCard, type AttachmentItem } from './attachment-card';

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
  /** Só nas mensagens com anexo (o texto é a legenda e pode ser vazio). */
  attachment?: AttachmentItem | undefined;
}

export interface MessageListProps {
  /** Em ordem de envio (a mais antiga primeiro). */
  messages: MessageItem[];
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (id: string) => void;
  /** Baixar o anexo de uma mensagem. */
  onDownload?: ((id: string) => void) | undefined;
  /** "Bia está digitando...", já pronto; `null` quando ninguém digita. */
  typing?: string | null | undefined;
}

const TAIL = 12;

/**
 * Rabinho triangular no canto de cima do balão. Fica numa caixa própria, ao lado do balão e
 * sobrepondo 1 px da borda dele (o Android corta o que é desenhado fora dos limites de uma View).
 * Um triângulo na cor da borda e, por cima, outro na cor do fundo, 1 px menor, que abre a borda do
 * balão onde o rabinho se junta a ele. `left` para quem recebe, `right` para as próprias.
 */
function Tail({ side, color }: { side: 'left' | 'right'; color: string }) {
  const palette = usePalette();
  const left = side === 'left';
  const inner = TAIL - 2; // 2 px a menos: a diagonal do contorno fica com ~1,4 px de espessura.
  const triangle = {
    position: 'absolute',
    width: 0,
    height: 0,
    borderColor: 'transparent',
  } as const;
  const edge = left ? 'borderLeftWidth' : 'borderRightWidth';
  return (
    <View
      pointerEvents="none"
      style={{
        width: TAIL + 1,
        height: TAIL,
        zIndex: 1,
        [left ? 'marginRight' : 'marginLeft']: -1,
      }}
    >
      <View
        style={{
          ...triangle,
          top: 0,
          left: left ? 0 : 1,
          borderTopWidth: TAIL,
          [edge]: TAIL,
          borderTopColor: color,
        }}
      />
      <View
        style={{
          ...triangle,
          top: 1,
          left: left ? TAIL + 1 - inner : 0,
          borderTopWidth: inner,
          [edge]: inner,
          borderTopColor: palette.bg,
        }}
      />
    </View>
  );
}

/** O balão com o texto (ou a legenda) e o rabinho. */
function TextBubble({ message, edge }: { message: MessageItem; edge: string }) {
  return (
    <View style={{ flexDirection: 'row', maxWidth: '94%' }}>
      {message.mine ? null : <Tail side="left" color={edge} />}
      <View
        style={{
          flexShrink: 1,
          borderWidth: 1,
          borderColor: edge,
          paddingVertical: spacing[2],
          paddingHorizontal: spacing[3],
        }}
      >
        <MonoText tone={message.unreadable ? 'muted' : 'fg'}>{message.text}</MonoText>
      </View>
      {message.mine ? <Tail side="right" color={edge} /> : null}
    </View>
  );
}

/** `[falhou]`, o motivo e `[tentar de novo]`. */
function FailedRow({ message, onRetry }: { message: MessageItem; onRetry: (id: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[3] }}>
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
  );
}

function Bubble({
  message,
  onRetry,
  onDownload,
}: {
  message: MessageItem;
  onRetry: (id: string) => void;
  onDownload?: ((id: string) => void) | undefined;
}) {
  const palette = usePalette();
  const who = message.mine ? 'você' : message.senderName;
  const edge = message.mine ? palette.fg : palette.border;
  return (
    <View
      style={{
        alignItems: message.mine ? 'flex-end' : 'flex-start',
        gap: spacing[1],
        marginVertical: spacing[2],
      }}
    >
      {/* Só quem fala e o texto formam um elemento para o leitor de tela: as ações (baixar, tentar
          de novo) ficam de fora para continuarem alcançáveis. */}
      <View
        accessible
        accessibilityLabel={`${who}, ${message.time}${message.text ? `: ${message.text}` : ''}`}
        style={{ alignItems: message.mine ? 'flex-end' : 'flex-start', gap: spacing[1] }}
      >
        <MonoText size="xs" tone="muted">
          <MonoText size="xs" tone={message.mine ? 'fg' : 'muted'} bold={message.mine}>
            {who}
          </MonoText>
          {` · ${message.time}`}
        </MonoText>
        {message.text || !message.attachment ? <TextBubble message={message} edge={edge} /> : null}
      </View>
      {message.attachment ? (
        <AttachmentCard
          attachment={message.attachment}
          mine={message.mine}
          canDownload={message.status === 'sent' && onDownload !== undefined}
          onDownload={() => onDownload?.(message.id)}
        />
      ) : null}
      {message.status === 'sending' ? (
        <MonoText size="xs" tone="muted">
          enviando...
        </MonoText>
      ) : null}
      {message.status === 'failed' ? <FailedRow message={message} onRetry={onRetry} /> : null}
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
  onDownload,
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
        renderItem={({ item }) => (
          <Bubble message={item} onRetry={onRetry} onDownload={onDownload} />
        )}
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

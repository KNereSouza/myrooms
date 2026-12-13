import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing } from '../foundations/theme';
import { Heading } from '../heading/heading';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Composer, type ComposerProps } from './composer';
import { MessageList, type MessageListProps } from './message-list';

export type ChatPanelState = 'loading' | 'ready' | 'unreadable' | 'error';

export interface ChatPanelProps {
  title: string;
  /** Linha pequena sob o título: a presença `[online]` ou `3 membros`. */
  subtitle?: string | undefined;
  state: ChatPanelState;
  errorText?: string | undefined;
  onReload?: (() => void) | undefined;
  /** Abre o gerenciamento de membros (grupos). */
  onMembers?: (() => void) | undefined;
  onBack?: (() => void) | undefined;
  list: MessageListProps;
  composer: ComposerProps;
}

function Body({ props }: { props: ChatPanelProps }) {
  if (props.state === 'loading') {
    return <Loading label="abrindo a sala" />;
  }
  if (props.state === 'unreadable') {
    return (
      <TerminalLine tone="danger" accessibilityRole="alert">
        não foi possível abrir esta sala neste aparelho. a chave dela não abre com a sua.
      </TerminalLine>
    );
  }
  if (props.state === 'error') {
    return (
      <View style={{ gap: spacing[3], alignItems: 'flex-start' }}>
        <TerminalLine tone="danger" accessibilityRole="alert">
          {props.errorText ?? 'não foi possível agora. tente de novo.'}
        </TerminalLine>
        {props.onReload ? (
          <Button variant="link" label="tentar de novo" onPress={props.onReload} />
        ) : null}
      </View>
    );
  }
  return (
    <>
      <MessageList {...props.list} />
      <Composer {...props.composer} />
    </>
  );
}

/**
 * A conversa aberta (mobile): `[voltar]`, título e mensagens com o compositor embaixo. Quem hospeda a tela
 * cuida do teclado (`KeyboardAvoidingView` na raiz da tela, ver o `ChatScreen` do mobile). Estados: abrindo, pronta, sem como abrir e erro de rede.
 */
export function ChatPanel(props: ChatPanelProps) {
  return (
    <View style={{ flex: 1, gap: spacing[3] }}>
      <View style={{ gap: spacing[2] }}>
        {props.onBack ? (
          <View style={{ flexDirection: 'row' }}>
            <Button
              variant="link"
              label="<"
              accessibilityLabel="voltar"
              hitSlop={16}
              onPress={props.onBack}
            />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <Heading level={2} prefix="#">
              {props.title}
            </Heading>
            {props.subtitle ? (
              <MonoText size="xs" tone="muted">
                {props.subtitle}
              </MonoText>
            ) : null}
          </View>
          {props.onMembers ? (
            <Button variant="link" label="membros" onPress={props.onMembers} />
          ) : null}
        </View>
      </View>
      <Body props={props} />
    </View>
  );
}

import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { Button } from './button';
import { Composer, type ComposerProps } from './composer';
import { Heading } from './heading';
import { Loading } from './loading';
import { MessageList, type MessageListProps } from './message-list';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { spacing } from './theme';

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
  /** Distância do topo da tela até este painel, para o teclado não cobrir o compositor. */
  keyboardOffset?: number | undefined;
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
 * A conversa aberta (mobile): `[voltar]`, título e mensagens com o compositor embaixo. O teclado
 * empurra o compositor (não o cobre). Estados: abrindo, pronta, sem como abrir e erro de rede.
 */
export function ChatPanel(props: ChatPanelProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={props.keyboardOffset ?? 0}
      style={{ flex: 1, gap: spacing[3] }}
    >
      <View style={{ gap: spacing[2] }}>
        {props.onBack ? (
          <View style={{ flexDirection: 'row' }}>
            <Button variant="link" label="voltar" onPress={props.onBack} />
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
    </KeyboardAvoidingView>
  );
}

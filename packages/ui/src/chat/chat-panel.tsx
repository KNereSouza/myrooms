import { Button } from '../button/button';
import { Heading } from '../heading/heading';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Composer, type ComposerProps } from './composer';
import { MessageList, type MessageListProps } from './message-list';

export type ChatPanelState = 'loading' | 'ready' | 'unreadable' | 'error';

export interface ChatPanelProps {
  /** Nome da outra pessoa (DM) ou da sala. */
  title: string;
  /** Linha pequena sob o título: a presença `[online]` ou `3 membros`. */
  subtitle?: string | undefined;
  state: ChatPanelState;
  /** Texto do erro quando `state` é `error`. */
  errorText?: string | undefined;
  onReload?: (() => void) | undefined;
  /** Abre o gerenciamento de membros (grupos). */
  onMembers?: (() => void) | undefined;
  /** Só no celular: volta para a lista. */
  onBack?: (() => void) | undefined;
  list: Omit<MessageListProps, 'label'>;
  composer: ComposerProps;
}

function Body({ props }: { props: ChatPanelProps }) {
  if (props.state === 'loading') {
    return <Loading label="abrindo a sala" />;
  }
  if (props.state === 'unreadable') {
    return (
      <TerminalLine tone="danger" role="alert">
        não foi possível abrir esta sala neste aparelho. a chave dela não abre com a sua.
      </TerminalLine>
    );
  }
  if (props.state === 'error') {
    return (
      <div className="flex flex-col items-start gap-3">
        <TerminalLine tone="danger" role="alert">
          {props.errorText ?? 'não foi possível agora. tente de novo.'}
        </TerminalLine>
        {props.onReload ? (
          <Button variant="link" size="sm" onClick={props.onReload}>
            tentar de novo
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <>
      <MessageList {...props.list} label={`conversa: ${props.title}`} />
      <Composer {...props.composer} />
    </>
  );
}

/**
 * A conversa aberta: título, mensagens e compositor. Tem quatro estados: abrindo, pronta, sem
 * como abrir (a chave não abre) e erro de rede.
 */
export function ChatPanel(props: ChatPanelProps) {
  return (
    <section className="flex h-full min-h-0 flex-col gap-4" aria-label={props.title}>
      <header className="flex items-center gap-3">
        {props.onBack ? (
          <Button variant="link" size="sm" aria-label="voltar" onClick={props.onBack}>
            {'<'}
          </Button>
        ) : null}
        <div className="min-w-0 flex-1">
          <Heading level={2} className="truncate">
            {props.title}
          </Heading>
          {props.subtitle ? <p className="m-0 text-xs text-muted">{props.subtitle}</p> : null}
        </div>
        {props.onMembers ? (
          <Button variant="link" size="sm" onClick={props.onMembers}>
            membros
          </Button>
        ) : null}
      </header>
      <Body props={props} />
    </section>
  );
}

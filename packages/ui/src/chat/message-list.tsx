import { useEffect, useLayoutEffect, useRef } from 'react';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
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
  /** Não decifrou: o texto é o aviso de "ilegível". */
  unreadable?: boolean | undefined;
  /** Só em `failed`: o motivo, na voz da marca. */
  error?: string | undefined;
  /** Só nas mensagens com anexo (o texto é a legenda e pode ser vazio). */
  attachment?: AttachmentItem | undefined;
}

export interface MessageListProps {
  messages: MessageItem[];
  /** Há páginas anteriores no servidor. */
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (id: string) => void;
  /** Baixar o anexo de uma mensagem. */
  onDownload?: ((id: string) => void) | undefined;
  /** "Bia está digitando...", já pronto; `null` quando ninguém digita. */
  typing?: string | null | undefined;
  /** Nome acessível da região (`conversa com Bia`). */
  label: string;
}

/** Distância do fim (px) a partir da qual a lista deixa de "grudar" no fim ao chegar mensagem. */
const STICK_PX = 80;
/** Perto do topo (px), busca a página anterior sozinha. */
const TOP_PX = 40;

const STATUS_TEXT: Record<MessageState, string | null> = {
  sending: 'enviando...',
  sent: null,
  failed: null,
};

function Bubble({
  message,
  onRetry,
  onDownload,
}: {
  message: MessageItem;
  onRetry: (id: string) => void;
  onDownload?: ((id: string) => void) | undefined;
}) {
  const who = message.mine ? 'você' : message.senderName;
  const status = STATUS_TEXT[message.status];
  return (
    <li
      className={cx('flex flex-col gap-1', message.mine ? 'items-end text-right' : 'items-start')}
    >
      <p className="m-0 text-xs text-muted">
        <span className={message.mine ? 'font-bold text-fg' : ''}>{who}</span>
        {` · ${message.time}`}
      </p>
      {message.text || !message.attachment ? (
        <p
          className={cx(
            'relative m-0 max-w-[85%] whitespace-pre-wrap break-words border px-3 py-2 text-left text-sm',
            // Rabinho triangular no canto de cima: `before` é o contorno e `after` o miolo (cor do fundo).
            'before:absolute before:-top-px before:h-0 before:w-0 before:border-t-[12px] before:content-[""]',
            'after:absolute after:top-0 after:h-0 after:w-0 after:border-t-[10px] after:content-[""]',
            message.mine
              ? 'border-fg text-fg before:-right-[13px] before:border-r-[12px] before:border-t-fg before:border-r-transparent after:-right-[10px] after:border-r-[10px] after:border-t-bg after:border-r-transparent'
              : 'border-border text-fg before:-left-[13px] before:border-l-[12px] before:border-t-border before:border-l-transparent after:-left-[10px] after:border-l-[10px] after:border-t-bg after:border-l-transparent',
            message.unreadable ? 'text-muted' : '',
          )}
        >
          {message.text}
        </p>
      ) : null}
      {message.attachment ? (
        <AttachmentCard
          attachment={message.attachment}
          mine={message.mine}
          canDownload={message.status === 'sent' && onDownload !== undefined}
          onDownload={() => onDownload?.(message.id)}
        />
      ) : null}
      {status ? <span className="text-xs text-muted">{status}</span> : null}
      {message.status === 'failed' ? (
        <span className="flex items-center gap-2 text-xs">
          <span className="text-danger">[falhou]</span>
          {message.error ? <span className="text-muted">{message.error}</span> : null}
          <Button variant="link" size="sm" onClick={() => onRetry(message.id)}>
            tentar de novo
          </Button>
        </span>
      ) : null}
    </li>
  );
}

/**
 * Conversa: mensagens com remetente e hora; as próprias à direita, com o rótulo `você` e a borda
 * `fg` (não dependem de cor). É uma região `log`: leitores de tela anunciam o que chega. Cola no fim
 * ao chegar mensagem, mantém a posição ao carregar o histórico e busca a página anterior ao rolar
 * até o topo.
 */
export function MessageList({
  messages,
  hasMore,
  loadingOlder,
  onLoadOlder,
  onRetry,
  onDownload,
  typing,
  label,
}: MessageListProps) {
  const box = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const before = useRef({ height: 0, firstId: '' });
  const firstId = messages[0]?.id ?? '';
  const lastMine = messages.at(-1)?.mine ?? false;

  // Página anterior chegou (a primeira mensagem mudou): mantém o que se lia no mesmo lugar.
  useLayoutEffect(() => {
    const el = box.current;
    if (el && before.current.firstId && before.current.firstId !== firstId && !stuck.current) {
      el.scrollTop += el.scrollHeight - before.current.height;
    }
    before.current = { height: el?.scrollHeight ?? 0, firstId };
  }, [firstId]);

  // Mensagem nova: cola no fim se já estava no fim (ou se foi a própria pessoa que enviou).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `messages.length` é o gatilho (chegou mensagem), não um valor lido
  useEffect(() => {
    const el = box.current;
    if (el && (stuck.current || lastMine)) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, lastMine]);

  const onScroll = () => {
    const el = box.current;
    if (!el) {
      return;
    }
    stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
    if (el.scrollTop < TOP_PX && hasMore && !loadingOlder) {
      onLoadOlder();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div
        ref={box}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: região rolável precisa de foco para rolar pelo teclado (axe: scrollable-region-focusable)
        tabIndex={0}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto border border-border p-4 outline-none focus-visible:border-fg"
      >
        {hasMore ? (
          <div className="self-center">
            {loadingOlder ? (
              <Loading label="carregando mensagens" />
            ) : (
              <Button variant="link" size="sm" onClick={onLoadOlder}>
                carregar anteriores
              </Button>
            )}
          </div>
        ) : null}
        {messages.length === 0 ? (
          <TerminalLine>nenhuma mensagem ainda. diga oi.</TerminalLine>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {messages.map((m) => (
              <Bubble key={m.id} message={m} onRetry={onRetry} onDownload={onDownload} />
            ))}
          </ul>
        )}
      </div>
      <p aria-live="polite" className="m-0 min-h-4 text-xs text-muted">
        {typing ?? ''}
      </p>
    </div>
  );
}

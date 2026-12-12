import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
import { TerminalLine } from '../terminal-line/terminal-line';
import { composerState, isSendKey, MESSAGE_LIMIT } from './chat-format';

export interface ComposerProps {
  /** Devolve `null` se aceitou a mensagem, ou o texto do erro (o campo é mantido). */
  onSend: (text: string) => Promise<string | null>;
  /** A pessoa está digitando (o chamador limita o envio do aviso). */
  onTyping?: (() => void) | undefined;
  disabled?: boolean | undefined;
  limit?: number | undefined;
}

/**
 * Compositor: `Enter` envia, `Shift+Enter` quebra a linha, `↵` também envia (sempre quadrado, 1x1; só o campo cresce). O contador
 * `n/4000` aparece à direita quando há texto; passando do limite o texto avisa e o envio fica desligado.
 */
export function Composer({
  onSend,
  onTyping,
  disabled = false,
  limit = MESSAGE_LIMIT,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const state = composerState(text, limit);

  const submit = async () => {
    if (!state.canSend || busy || disabled) {
      return;
    }
    setBusy(true);
    const failure = await onSend(text);
    setBusy(false);
    setError(failure);
    if (!failure) {
      setText('');
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      isSendKey({
        key: event.key,
        shiftKey: event.shiftKey,
        isComposing: event.nativeEvent.isComposing,
      })
    ) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <div className="flex items-end gap-3">
        <textarea
          aria-label="mensagem"
          aria-invalid={state.over ? true : undefined}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder="escreva uma mensagem"
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
            onTyping?.();
          }}
          onKeyDown={onKeyDown}
          className="min-h-10 min-w-0 flex-1 resize-none border border-border bg-bg/60 px-3 py-2 font-mono text-sm text-fg outline-none backdrop-blur-md transition-colors placeholder:text-muted/50 hover:border-muted focus:border-fg aria-invalid:border-danger disabled:cursor-default disabled:opacity-30"
        />
        <Button
          type="submit"
          aria-label="enviar"
          title="enviar (Enter)"
          brackets={false}
          disabled={disabled || busy || !state.canSend}
          className="h-10 w-10 shrink-0 px-0 py-0 text-2xl"
        >
          ↵
        </Button>
      </div>
      {state.count > 0 ? (
        <p className={cx('m-0 text-right text-xs', state.over ? 'text-danger' : 'text-muted')}>
          {`${state.count}/${limit}`}
          {state.over ? ' [acima do limite]' : ''}
        </p>
      ) : null}
      {error ? (
        <TerminalLine tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : null}
    </form>
  );
}

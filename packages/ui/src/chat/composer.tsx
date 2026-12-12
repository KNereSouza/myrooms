import { type ChangeEvent, type FormEvent, type KeyboardEvent, useRef, useState } from 'react';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
import { TerminalLine } from '../terminal-line/terminal-line';
import { AttachmentChip } from './attachment-chip';
import {
  attachmentIssue,
  composerState,
  fileSizeLabel,
  isSendKey,
  MAX_FILE_BYTES,
  MESSAGE_LIMIT,
} from './chat-format';

export interface ComposerProps {
  /**
   * Devolve `null` se aceitou a mensagem, ou o texto do erro (o campo e o arquivo são mantidos).
   * `file` só vem quando a pessoa escolheu um arquivo (a legenda é o `text`, pode ser vazia).
   */
  onSend: (text: string, file?: File) => Promise<string | null>;
  /** A pessoa está digitando (o chamador limita o envio do aviso). */
  onTyping?: (() => void) | undefined;
  disabled?: boolean | undefined;
  limit?: number | undefined;
  /** Mostra o `[+]` para anexar um arquivo. */
  canAttach?: boolean | undefined;
  /** Tamanho máximo do arquivo, em bytes (padrão 100 MiB). */
  maxFileBytes?: number | undefined;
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
  canAttach = false,
  maxFileBytes = MAX_FILE_BYTES,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const state = composerState(text, limit, file !== null);

  const submit = async () => {
    if (!state.canSend || busy || disabled) {
      return;
    }
    setBusy(true);
    const failure = await (file ? onSend(text, file) : onSend(text));
    setBusy(false);
    setError(failure);
    if (!failure) {
      setText('');
      setFile(null);
    }
  };

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    // Zera o campo: escolher o mesmo arquivo de novo (depois de tirar) precisa disparar o evento.
    event.target.value = '';
    if (!picked) {
      return;
    }
    const issue = attachmentIssue(picked, maxFileBytes);
    setError(issue);
    if (!issue) {
      setFile(picked);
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
      {file ? (
        <AttachmentChip
          name={file.name}
          sizeLabel={fileSizeLabel(file.size)}
          disabled={busy}
          onRemove={() => {
            setFile(null);
            setError(null);
          }}
        />
      ) : null}
      <div className="flex items-end gap-3">
        {canAttach ? (
          <>
            <input
              ref={picker}
              type="file"
              hidden
              tabIndex={-1}
              aria-hidden="true"
              onChange={onPick}
            />
            <Button
              aria-label="anexar arquivo"
              title="anexar arquivo"
              disabled={disabled || busy}
              onClick={() => picker.current?.click()}
              className="h-10 w-10 shrink-0 px-0 py-0"
            >
              +
            </Button>
          </>
        ) : null}
        <textarea
          aria-label="mensagem"
          aria-invalid={state.over ? true : undefined}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={file ? 'legenda (opcional)' : 'escreva uma mensagem'}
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

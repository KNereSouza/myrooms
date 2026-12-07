import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface ChangePassphraseFormProps {
  /** Valida a frase nova e a confirmação (use `validatePassphrasePair` do crypto-core). `null` = válido. */
  validate: (passphrase: string, confirmation: string) => string | null;
  /** Troca de fato. `null` = deu certo; texto = mensagem de erro (frase atual errada, rede...). */
  onSubmit: (current: string, next: string) => Promise<string | null>;
  /** Mínimo de caracteres, só para a dica. */
  minLength: number;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'pending' }
  | { kind: 'done' }
  | { kind: 'error'; message: ReactNode };

/**
 * Trocar a frase-senha: atual, nova e confirmação. A chave privada não muda; só o cofre é
 * recifrado no aparelho. A frase nunca sai daqui. Depois de trocar, os campos são limpos.
 */
export function ChangePassphraseForm({ validate, onSubmit, minLength }: ChangePassphraseFormProps) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const pending = status.kind === 'pending';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validate(next, confirmation);
    setFieldError(invalid);
    if (invalid) {
      return;
    }
    setStatus({ kind: 'pending' });
    const failure = await onSubmit(current, next);
    if (failure) {
      setStatus({ kind: 'error', message: failure });
      return;
    }
    setCurrent('');
    setNext('');
    setConfirmation('');
    setStatus({ kind: 'done' });
  };

  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setFieldError(null);
    setStatus({ kind: 'idle' });
  };

  return (
    <form className="flex max-w-sm flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
      <fieldset disabled={pending} className="m-0 flex flex-col gap-4 border-0 p-0">
        <Input
          label="frase-senha atual"
          type="password"
          revealable
          autoComplete="current-password"
          value={current}
          onChange={(e) => edit(setCurrent)(e.target.value)}
        />
        <Input
          label="frase-senha nova"
          type="password"
          revealable
          autoComplete="new-password"
          value={next}
          onChange={(e) => edit(setNext)(e.target.value)}
          hint={`${minLength}+ caracteres. suas conversas continuam abertas.`}
        />
        <Input
          label="confirmar a nova"
          type="password"
          revealable
          autoComplete="new-password"
          value={confirmation}
          onChange={(e) => edit(setConfirmation)(e.target.value)}
          error={fieldError ?? undefined}
        />
      </fieldset>
      {pending ? (
        <Loading label="trocando a frase-senha" />
      ) : (
        <div>
          <Button type="submit" disabled={current === ''}>
            trocar frase-senha
          </Button>
        </div>
      )}
      {status.kind === 'error' ? (
        <TerminalLine tone="danger" role="alert">
          {status.message}
        </TerminalLine>
      ) : null}
      {status.kind === 'done' ? (
        <TerminalLine tone="ok" role="status">
          frase-senha trocada. use a nova da próxima vez que desbloquear.
        </TerminalLine>
      ) : null}
    </form>
  );
}

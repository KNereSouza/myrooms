import { type FormEvent, type FormHTMLAttributes, type ReactNode, useState } from 'react';
import { Button } from '../button/button';
import { Heading } from '../heading/heading';
import { Input } from '../input/input';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface PinSetupFormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** Recebe o PIN já validado. O app gera as chaves (crypto-core) e envia o material cifrado. */
  onSubmit: (pin: string) => void;
  /** Regra de validação (use `validatePinPair` do `@myrooms/crypto-core`). `null` = válido. */
  validate: (pin: string, confirmation: string) => string | null;
  /** Gerando chaves: troca o botão por `> gerando chaves..._`. */
  pending?: boolean | undefined;
  /** Erro vindo do app (ex.: falha ao salvar as chaves). */
  error?: ReactNode | undefined;
}

/** Registro, passo 2: criação do PIN mestre que cifra a chave privada E2EE no dispositivo. */
export function PinSetupForm({
  onSubmit,
  validate,
  pending = false,
  error,
  className,
  ...rest
}: PinSetupFormProps) {
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validate(pin, confirmation);
    setFieldError(invalid);
    if (!invalid) {
      onSubmit(pin);
    }
  };

  return (
    <form className={cx('flex flex-col gap-6', className)} onSubmit={submit} noValidate {...rest}>
      <div className="flex flex-col gap-2">
        <Heading level={1}>pin mestre</Heading>
        <TerminalLine tone="fg">passo 2/2 -- proteja suas chaves</TerminalLine>
      </div>
      <div className="flex flex-col gap-1">
        <TerminalLine>
          o pin cifra sua chave privada neste dispositivo. ele nunca é enviado.
        </TerminalLine>
        <TerminalLine>sem o pin não há como recuperar suas conversas. guarde-o bem.</TerminalLine>
      </div>
      <fieldset disabled={pending} className="m-0 flex flex-col gap-4 border-0 p-0">
        <Input
          label="pin"
          type="password"
          autoComplete="new-password"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setFieldError(null);
          }}
          hint="6+ caracteres. uma frase vale mais que números."
        />
        <Input
          label="confirmar pin"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(e) => {
            setConfirmation(e.target.value);
            setFieldError(null);
          }}
          error={fieldError ?? undefined}
        />
      </fieldset>
      {pending ? (
        <Loading label="gerando chaves..." />
      ) : (
        <Button type="submit" className="w-full">
          criar pin
        </Button>
      )}
      {error ? (
        <TerminalLine tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : null}
    </form>
  );
}

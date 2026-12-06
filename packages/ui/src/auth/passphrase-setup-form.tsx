import { type FormEvent, type FormHTMLAttributes, type ReactNode, useState } from 'react';
import { Button } from '../button/button';
import { Card } from '../card/card';
import { Heading } from '../heading/heading';
import { Input } from '../input/input';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface PassphraseSetupFormProps
  extends Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** Recebe a frase-senha já validada. O app gera as chaves (crypto-core) e envia só o cofre. */
  onSubmit: (passphrase: string) => void;
  /** Regra de validação (use `validatePassphrasePair` do `@myrooms/crypto-core`). `null` = válido. */
  validate: (passphrase: string, confirmation: string) => string | null;
  /** Gera uma frase-senha forte (use `generatePassphrase` do `@myrooms/crypto-core`). */
  generate: () => string;
  /** Copia para a área de transferência (no web, `navigator.clipboard.writeText`). */
  copy: (text: string) => Promise<void>;
  /** Mínimo de caracteres, só para o texto de ajuda (`PASSPHRASE_MIN_LENGTH`). */
  minLength: number;
  /** Gerando chaves: troca o botão por `> gerando chaves..._`. */
  pending?: boolean | undefined;
  /** Erro vindo do app (ex.: falha ao salvar o cofre). */
  error?: ReactNode | undefined;
}

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Registro, passo 2: criação da frase-senha que tranca a chave privada E2EE. O gerador vem em
 * primeiro plano; quem preferir digita a própria.
 */
export function PassphraseSetupForm({
  onSubmit,
  validate,
  generate,
  copy,
  minLength,
  pending = false,
  error,
  className,
  ...rest
}: PassphraseSetupFormProps) {
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [generated, setGenerated] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const applyGenerated = () => {
    const phrase = generate();
    setGenerated(phrase);
    setPassphrase(phrase);
    setConfirmation(phrase);
    setCopyState('idle');
    setFieldError(null);
  };

  const copyGenerated = async () => {
    if (!generated) {
      return;
    }
    try {
      await copy(generated);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setGenerated(null);
    setFieldError(null);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validate(passphrase, confirmation);
    setFieldError(invalid);
    if (!invalid) {
      onSubmit(passphrase);
    }
  };

  return (
    <form className={cx('flex flex-col gap-6', className)} onSubmit={submit} noValidate {...rest}>
      <div className="flex flex-col gap-2">
        <Heading level={1}>frase-senha</Heading>
        <TerminalLine tone="fg">passo 2/2 -- proteja suas chaves</TerminalLine>
      </div>
      <div className="flex flex-col gap-1">
        <TerminalLine>
          a frase-senha tranca sua chave privada. ela nunca sai do aparelho.
        </TerminalLine>
        <TerminalLine>sem ela não há como recuperar suas conversas. guarde-a bem.</TerminalLine>
      </div>
      <fieldset disabled={pending} className="m-0 flex flex-col gap-4 border-0 p-0">
        {generated ? (
          <Card className="flex flex-col gap-3">
            <output aria-label="frase-senha gerada" className="break-all text-fg">
              {generated}
            </output>
            <div className="flex flex-wrap gap-4">
              <Button type="button" variant="link" onClick={() => void copyGenerated()}>
                {copyState === 'copied' ? 'copiado' : 'copiar'}
              </Button>
              <Button type="button" variant="link" onClick={applyGenerated}>
                gerar outra
              </Button>
            </div>
            <TerminalLine tone={copyState === 'failed' ? 'danger' : 'muted'}>
              {copyState === 'failed'
                ? 'não deu para copiar. selecione e copie à mão.'
                : 'guarde num gerenciador de senhas. ela não aparece de novo.'}
            </TerminalLine>
          </Card>
        ) : (
          <Button type="button" className="w-full" onClick={applyGenerated}>
            gerar frase-senha
          </Button>
        )}
        <Input
          label="frase-senha"
          type="password"
          autoComplete="new-password"
          value={passphrase}
          onChange={(e) => edit(setPassphrase)(e.target.value)}
          hint={`${minLength}+ caracteres, ou gere uma acima.`}
        />
        <Input
          label="confirmar"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(e) => edit(setConfirmation)(e.target.value)}
          error={fieldError ?? undefined}
        />
      </fieldset>
      {pending ? (
        <Loading label="gerando chaves..." />
      ) : (
        <Button type="submit" className="w-full">
          criar frase-senha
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

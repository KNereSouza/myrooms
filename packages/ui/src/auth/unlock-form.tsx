import { type FormEvent, type FormHTMLAttributes, type ReactNode, useState } from 'react';
import { Button } from '../button/button';
import { Heading } from '../heading/heading';
import { Input } from '../input/input';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface UnlockFormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  /** Recebe a frase-senha digitada. O app abre o cofre (`unlockIdentity` do crypto-core). */
  onSubmit: (passphrase: string) => void;
  /** Sair da conta (trocar de usuário). */
  onSignOut: () => void;
  /** Abrindo o cofre: troca o botão por `> abrindo cofre..._`. */
  pending?: boolean | undefined;
  /** Ex.: `frase-senha incorreta`. */
  error?: ReactNode | undefined;
}

/**
 * Desbloqueio: o cofre existe no servidor, mas a chave privada não está neste aparelho (aparelho
 * novo ou app reaberto). A frase-senha abre o cofre localmente.
 */
export function UnlockForm({
  onSubmit,
  onSignOut,
  pending = false,
  error,
  className,
  ...rest
}: UnlockFormProps) {
  const [passphrase, setPassphrase] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (passphrase.length > 0) {
      onSubmit(passphrase);
    }
  };

  return (
    <form className={cx('flex flex-col gap-6', className)} onSubmit={submit} noValidate {...rest}>
      <div className="flex flex-col gap-2">
        <Heading level={1}>desbloquear</Heading>
        <TerminalLine tone="fg">cofre trancado -- digite sua frase-senha</TerminalLine>
      </div>
      <TerminalLine>a frase-senha abre suas chaves neste aparelho. ela não é enviada.</TerminalLine>
      <fieldset disabled={pending} className="m-0 flex flex-col gap-4 border-0 p-0">
        <Input
          label="frase-senha"
          type="password"
          autoComplete="current-password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          error={error ?? undefined}
        />
      </fieldset>
      {pending ? (
        <Loading label="abrindo cofre..." />
      ) : (
        <Button type="submit" className="w-full" disabled={passphrase.length === 0}>
          desbloquear
        </Button>
      )}
      <div className="flex flex-col gap-1">
        <TerminalLine>esqueceu? sem a frase-senha o cofre não abre, nem por nós.</TerminalLine>
        <div>
          <Button type="button" variant="link" onClick={onSignOut} disabled={pending}>
            sair
          </Button>
        </div>
      </div>
    </form>
  );
}

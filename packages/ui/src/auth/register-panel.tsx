import type { HTMLAttributes, ReactNode } from 'react';
import { Button } from '../button/button';
import { Heading } from '../heading/heading';
import { cx } from '../lib/cx';
import { TerminalLine } from '../terminal-line/terminal-line';
import { ProviderButtons } from './login-panel';
import { AUTH_PROVIDERS, type AuthProvider } from './providers';

export interface RegisterPanelProps extends HTMLAttributes<HTMLElement> {
  onProvider: (provider: AuthProvider) => void;
  /** Volta para o login (`[já tenho conta]`). */
  onBack?: (() => void) | undefined;
  providers?: readonly AuthProvider[] | undefined;
  pending?: AuthProvider | null | undefined;
  error?: ReactNode | undefined;
  /** `2` nos clientes (SSO + frase-senha); `1` no admin, que não guarda chaves. */
  totalSteps?: 1 | 2 | undefined;
}

/** Registro, passo 1: primeiro acesso por SSO com um e-mail convidado. */
export function RegisterPanel({
  onProvider,
  onBack,
  providers = AUTH_PROVIDERS,
  pending = null,
  error,
  totalSteps = 2,
  className,
  ...rest
}: RegisterPanelProps) {
  return (
    <section className={cx('flex flex-col gap-6', className)} {...rest}>
      <div className="flex flex-col gap-2">
        <Heading level={1}>criar conta</Heading>
        <TerminalLine tone="fg">{`passo 1/${totalSteps} -- entre com o e-mail convidado`}</TerminalLine>
      </div>
      <div className="flex flex-col gap-1">
        <TerminalLine>
          o myrooms é por convite: só e-mails liberados por um admin entram.
        </TerminalLine>
        {totalSteps === 2 ? (
          <TerminalLine>
            no passo 2 você cria a frase-senha que protege suas conversas.
          </TerminalLine>
        ) : null}
      </div>
      <ProviderButtons
        providers={providers}
        verb="continuar"
        onProvider={onProvider}
        pending={pending}
      />
      {error ? (
        <TerminalLine tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : null}
      {onBack ? (
        <p className="text-xs text-muted">
          já tem conta?{' '}
          <Button variant="link" size="sm" onClick={onBack}>
            entrar
          </Button>
        </p>
      ) : null}
    </section>
  );
}

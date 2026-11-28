import type { HTMLAttributes, ReactNode } from 'react';
import { Button } from '../button/button';
import { Heading } from '../heading/heading';
import { cx } from '../lib/cx';
import { TerminalLine } from '../terminal-line/terminal-line';

export type AuthProvider = 'google' | 'github';

export const AUTH_PROVIDERS: readonly AuthProvider[] = ['google', 'github'];

export interface ProviderButtonsProps {
  providers: readonly AuthProvider[];
  /** Verbo do botão: `entrar com google`, `continuar com github`. */
  verb: string;
  onProvider: (provider: AuthProvider) => void;
  /** Provedor em andamento: desabilita todos e mostra `...` no escolhido. */
  pending?: AuthProvider | null | undefined;
}

/** Botões de SSO empilhados, largura total. */
export function ProviderButtons({
  providers,
  verb,
  onProvider,
  pending = null,
}: ProviderButtonsProps) {
  return (
    <div className="flex flex-col gap-3">
      {providers.map((provider) => (
        <Button
          key={provider}
          className="w-full"
          disabled={pending !== null}
          aria-busy={pending === provider || undefined}
          onClick={() => onProvider(provider)}
        >
          {`${verb} com ${provider}${pending === provider ? '...' : ''}`}
        </Button>
      ))}
    </div>
  );
}

export interface LoginPanelProps extends HTMLAttributes<HTMLElement> {
  onProvider: (provider: AuthProvider) => void;
  /** Leva à tela de registro. Sem ele, o link `[criar conta]` não aparece. */
  onCreateAccount?: (() => void) | undefined;
  providers?: readonly AuthProvider[] | undefined;
  pending?: AuthProvider | null | undefined;
  /** Mensagem de erro (`> ...` em `danger`). */
  error?: ReactNode | undefined;
}

/** Painel de login: só SSO (Google/GitHub), restrito à allowlist. */
export function LoginPanel({
  onProvider,
  onCreateAccount,
  providers = AUTH_PROVIDERS,
  pending = null,
  error,
  className,
  ...rest
}: LoginPanelProps) {
  return (
    <section className={cx('flex flex-col gap-6', className)} {...rest}>
      <div className="flex flex-col gap-2">
        <Heading level={1}>entrar</Heading>
        <TerminalLine>acesso só por convite</TerminalLine>
      </div>
      <ProviderButtons
        providers={providers}
        verb="entrar"
        onProvider={onProvider}
        pending={pending}
      />
      {error ? (
        <TerminalLine tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : null}
      {onCreateAccount ? (
        <p className="text-xs text-muted">
          primeira vez?{' '}
          <Button variant="link" size="sm" onClick={onCreateAccount}>
            criar conta
          </Button>
        </p>
      ) : null}
    </section>
  );
}

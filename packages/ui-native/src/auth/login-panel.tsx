import { TerminalLine } from '../terminal-line/terminal-line';
import { ProviderButtons, SwitchLink, Title } from './auth-parts';
import type { AuthProvider } from './auth-providers';

export interface LoginPanelProps {
  onProvider: (provider: AuthProvider) => void;
  onCreateAccount?: (() => void) | undefined;
  pending?: AuthProvider | null | undefined;
  error?: string | null | undefined;
}

/** Login: só SSO, restrito à allowlist. */
export function LoginPanel({ onProvider, onCreateAccount, pending, error }: LoginPanelProps) {
  return (
    <>
      <Title title="entrar" line="acesso só por convite" />
      <ProviderButtons verb="entrar" onProvider={onProvider} pending={pending} />
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
      {onCreateAccount ? (
        <SwitchLink question="primeira vez?" label="criar conta" onPress={onCreateAccount} />
      ) : null}
    </>
  );
}

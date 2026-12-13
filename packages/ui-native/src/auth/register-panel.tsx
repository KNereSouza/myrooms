import { View } from 'react-native';
import { spacing } from '../foundations/theme';
import { TerminalLine } from '../terminal-line/terminal-line';
import { ProviderButtons, SwitchLink, Title } from './auth-parts';
import type { AuthProvider } from './auth-providers';

export interface RegisterPanelProps {
  onProvider: (provider: AuthProvider) => void;
  onBack?: (() => void) | undefined;
  pending?: AuthProvider | null | undefined;
  error?: string | null | undefined;
}

/** Registro, passo 1: primeiro acesso por SSO com e-mail convidado. */
export function RegisterPanel({ onProvider, onBack, pending, error }: RegisterPanelProps) {
  return (
    <>
      <Title title="criar conta" line="passo 1/2: entre com o e-mail convidado" lineTone="fg" />
      <View style={{ gap: spacing[3] }}>
        <TerminalLine>
          o myrooms é por convite: só e-mails liberados por um admin entram.
        </TerminalLine>
        <TerminalLine>no passo 2 você cria a frase-senha que protege suas conversas.</TerminalLine>
      </View>
      <ProviderButtons verb="continuar" onProvider={onProvider} pending={pending} />
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
      {onBack ? <SwitchLink question="já tem conta?" label="entrar" onPress={onBack} /> : null}
    </>
  );
}

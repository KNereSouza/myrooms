import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface AccountCardProps {
  name: string;
  email: string;
  onSignOut: () => void;
}

/** Quem está logado neste aparelho, estado do cofre e `[sair]`. */
export function AccountCard({ name, email, onSignOut }: AccountCardProps) {
  const palette = usePalette();
  return (
    <View
      style={{
        alignSelf: 'stretch',
        borderWidth: 1,
        borderColor: palette.border,
        padding: spacing[4],
        gap: spacing[3],
      }}
    >
      <Heading level={2}>conta</Heading>
      <View style={{ gap: spacing[1] }}>
        <MonoText size="sm">{name}</MonoText>
        <MonoText size="xs" tone="muted">
          {email}
        </MonoText>
      </View>
      <TerminalLine tone="ok">chaves desbloqueadas neste aparelho</TerminalLine>
      <View style={{ flexDirection: 'row' }}>
        <Button variant="link" tone="danger" label="sair" onPress={onSignOut} />
      </View>
    </View>
  );
}

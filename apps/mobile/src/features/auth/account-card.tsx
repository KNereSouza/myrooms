import { Button, Heading, MonoText, spacing, TerminalLine, usePalette } from '@myrooms/ui-native';
import { View } from 'react-native';
import { authClient } from '../../shared/api/index';
import { useSignOut } from './use-sign-out';

/** Quem está logado neste aparelho, estado do cofre e `[sair]`. */
export function AccountCard() {
  const palette = usePalette();
  const { data: session } = authClient.useSession();
  const signOut = useSignOut();
  if (!session?.user) {
    return null;
  }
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
        <MonoText size="sm">{session.user.name}</MonoText>
        <MonoText size="xs" tone="muted">
          {session.user.email}
        </MonoText>
      </View>
      <TerminalLine tone="ok">chaves desbloqueadas neste aparelho</TerminalLine>
      <View style={{ flexDirection: 'row' }}>
        <Button variant="link" tone="danger" label="sair" onPress={() => void signOut()} />
      </View>
    </View>
  );
}

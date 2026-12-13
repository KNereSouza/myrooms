import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing } from '../foundations/theme';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { AUTH_PROVIDERS, type AuthProvider } from './auth-providers';

interface ProviderButtonsProps {
  verb: string;
  onProvider: (provider: AuthProvider) => void;
  pending?: AuthProvider | null | undefined;
  providers?: readonly AuthProvider[] | undefined;
}

export function ProviderButtons({
  verb,
  onProvider,
  pending = null,
  providers = AUTH_PROVIDERS,
}: ProviderButtonsProps) {
  return (
    <View style={{ gap: spacing[3] }}>
      {providers.map((p) => (
        <Button
          key={p}
          label={`${verb} com ${p}${pending === p ? '...' : ''}`}
          disabled={pending !== null}
          onPress={() => onProvider(p)}
        />
      ))}
    </View>
  );
}

export function Title({
  title,
  line,
  lineTone = 'muted',
}: {
  title: string;
  line: string;
  lineTone?: 'muted' | 'fg';
}) {
  return (
    <View style={{ gap: spacing[3] }}>
      <Heading level={1}>{title}</Heading>
      <TerminalLine tone={lineTone}>{line}</TerminalLine>
    </View>
  );
}

export function SwitchLink({
  question,
  label,
  onPress,
}: {
  question: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
      <MonoText tone="muted" size="xs">
        {question}
      </MonoText>
      <Button variant="link" label={label} onPress={onPress} />
    </View>
  );
}

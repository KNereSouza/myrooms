import { View } from 'react-native';
import { Button } from '../button/button';
import { spacing } from '../foundations/theme';
import { TerminalLine } from '../terminal-line/terminal-line';

export type OwnPresenceChoice = 'online' | 'away';

export interface PresenceChipProps {
  value: OwnPresenceChoice;
  onChange: (value: OwnPresenceChoice) => void;
  /** Conexão em tempo real aberta. Sem ela, o estado mostrado ainda não vale para os amigos. */
  connected: boolean;
}

/** Presença da própria pessoa: `[online]  ausente` e, sem conexão, o aviso em texto. */
export function PresenceChip({ value, onChange, connected }: PresenceChipProps) {
  return (
    <View style={{ gap: spacing[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
        {(['online', 'away'] as const).map((status) => (
          <Button
            key={status}
            variant="link"
            label={status === 'away' ? 'ausente' : status}
            brackets={value === status}
            accessibilityState={{ selected: value === status }}
            onPress={() => onChange(status)}
          />
        ))}
      </View>
      {connected ? null : (
        <TerminalLine tone="danger" accessibilityRole="alert">
          sem conexão em tempo real
        </TerminalLine>
      )}
    </View>
  );
}

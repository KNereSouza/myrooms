import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '../button/button';
import { spacing } from '../foundations/theme';
import { Heading } from '../heading/heading';

export interface ScreenHeaderProps {
  title: string;
  /** Presente nas telas empilhadas (Conta > Sessões): `[voltar]`. */
  onBack?: (() => void) | undefined;
  /** Lado direito (ação da tela). */
  right?: ReactNode;
}

/** Cabeçalho de tela: `[voltar]` quando há para onde voltar, título e uma ação à direita. */
export function ScreenHeader({ title, onBack, right }: ScreenHeaderProps) {
  return (
    <View style={{ gap: spacing[2] }}>
      {onBack ? (
        <View style={{ flexDirection: 'row' }}>
          <Button
            variant="link"
            label="<"
            accessibilityLabel="voltar"
            hitSlop={16}
            onPress={onBack}
          />
        </View>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing[3],
        }}
      >
        <Heading level={1} prefix={onBack ? '#' : null}>
          {title}
        </Heading>
        {right}
      </View>
    </View>
  );
}

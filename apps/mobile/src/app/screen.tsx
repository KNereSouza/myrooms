import { Backdrop, SCREEN_GUTTER, spacing } from '@myrooms/ui-native';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Moldura de toda tela de aba: fundo de pontos, margem segura e rolagem. */
export function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Backdrop variant="dots" />
      <ScrollView
        contentContainerStyle={{
          gap: spacing[6],
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: insets.top + spacing[4],
          paddingBottom: spacing[8],
        }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

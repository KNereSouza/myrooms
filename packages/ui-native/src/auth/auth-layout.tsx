import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { CipherRain } from '../cipher-rain/cipher-rain';
import { SCREEN_GUTTER, spacing, usePalette } from '../foundations/theme';
import { Wordmark } from '../wordmark/wordmark';

/**
 * Moldura das telas de acesso: chuva de ciphertext nas laterais, wordmark em loop, painel com fade.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  const palette = usePalette();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }, [fade]);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: palette.bg }}
    >
      <CipherRain gutter={SCREEN_GUTTER} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          gap: spacing[12],
          paddingHorizontal: SCREEN_GUTTER,
          paddingVertical: spacing[12],
        }}
      >
        <Wordmark mode="loop" size="md" />
        <Animated.View style={{ opacity: fade, gap: spacing[6] }}>{children}</Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

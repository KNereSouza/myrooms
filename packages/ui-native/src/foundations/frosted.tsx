import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { usePalette } from './theme';

/** Opacidade do `bg` sobre o blur, em hexadecimal (`99` ≈ 60%). */
const BG_ALPHA = '99';

export interface FrostedProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Fundo "fosco" de botões e campos: `bg` translúcido sobre um blur do que está atrás, para dar
 * solidez. iOS: blur real. Android: só o `bg` translúcido (o blur real pede um `BlurTargetView`
 * envolvendo o fundo da tela, ainda não ligado).
 */
export function Frosted({ children, style }: FrostedProps) {
  const palette = usePalette();
  const scheme = palette.bg === '#0a0a0a' ? 'dark' : 'light';
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <BlurView pointerEvents="none" tint={scheme} intensity={30} style={StyleSheet.absoluteFill} />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: `${palette.bg}${BG_ALPHA}` }]}
      />
      {children}
    </View>
  );
}

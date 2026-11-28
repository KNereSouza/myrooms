import { type ColorToken, colors, fontSize, opacity, spacing } from '@myrooms/design-tokens';
import { useColorScheme } from 'react-native';

/** Famílias carregadas pelo app com `expo-font` (`@expo-google-fonts/space-mono`). */
export const FONT = {
  regular: 'SpaceMono_400Regular',
  bold: 'SpaceMono_700Bold',
} as const;

export type Palette = Record<ColorToken, string>;

/** Paleta do tema atual (segue o SO; o app fixa `userInterfaceStyle` no app.json). */
export function usePalette(): Palette {
  return colors[useColorScheme() === 'light' ? 'light' : 'dark'];
}

export { fontSize, opacity, spacing };

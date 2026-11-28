import type { ColorToken } from '@myrooms/design-tokens';
import { Text, type TextProps } from 'react-native';
import { FONT, fontSize, usePalette } from './theme';

export type MonoSize = keyof typeof fontSize;

export interface MonoTextProps extends TextProps {
  tone?: ColorToken | undefined;
  size?: MonoSize | undefined;
  bold?: boolean | undefined;
}

/** Texto base: Space Mono, cor por token. Toda tipografia do ui-native passa por aqui. */
export function MonoText({
  tone = 'fg',
  size = 'sm',
  bold = false,
  style,
  ...rest
}: MonoTextProps) {
  const palette = usePalette();
  return (
    <Text
      style={[
        {
          color: palette[tone],
          fontFamily: bold ? FONT.bold : FONT.regular,
          fontSize: fontSize[size],
          lineHeight: Math.round(fontSize[size] * 1.4),
        },
        style,
      ]}
      {...rest}
    />
  );
}

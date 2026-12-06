/** `expo-blur` no Storybook: o `backdrop-filter` do navegador faz o papel do blur nativo. */
import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native-web';

export interface BlurViewProps extends ViewProps {
  intensity?: number;
  tint?: 'light' | 'dark' | 'default';
  children?: ReactNode;
}

export function BlurView({ intensity = 50, tint: _tint, style, ...rest }: BlurViewProps) {
  const blur = `blur(${Math.round(intensity / 3)}px)`;
  return (
    <View
      {...rest}
      style={[
        style,
        { backdropFilter: blur, WebkitBackdropFilter: blur } as Record<string, string>,
      ]}
    />
  );
}

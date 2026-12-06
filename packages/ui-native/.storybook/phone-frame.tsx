import { colors } from '@myrooms/design-tokens';
import type { ReactNode } from 'react';
import { useColorScheme } from './react-native-shim';

/** Moldura de celular (390×844, como um iPhone 14) para as telas. */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const palette = colors[useColorScheme()];
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        padding: 24,
        minHeight: '100vh',
        boxSizing: 'border-box',
        background: palette.bg,
      }}
    >
      <div
        style={{
          width: 390,
          height: 844,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: 40,
          border: `8px solid ${palette.border}`,
          position: 'relative',
          background: palette.bg,
        }}
      >
        {children}
      </div>
    </div>
  );
}

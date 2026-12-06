import type { ReactNode } from 'react';

/** Moldura de celular (390×844, como um iPhone 14) para as telas do `ui-native`. */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        padding: 24,
        background: 'var(--color-bg-subtle, transparent)',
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
          border: '8px solid #2a2a2a',
          boxShadow: '0 0 0 1px #444',
          position: 'relative',
          background: 'var(--color-bg)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

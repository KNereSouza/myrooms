import { brand, randomCipherChar, wordmarkMotion } from '@myrooms/design-tokens';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Text,
  useWindowDimensions,
  View,
  type ViewProps,
} from 'react-native';
import { MonoText } from '../foundations/mono-text';
import { FONT, type Palette, SCREEN_GUTTER, spacing, usePalette } from '../foundations/theme';
import {
  columnX,
  fitFontSize,
  SWEEP_END,
  SWEEP_LEAD,
  SWEEP_PAUSE_MS,
  SWEEP_TAIL,
  SWEEP_TRAVEL_MS,
  wordmarkColumns,
} from './wordmark-model';

export type WordmarkMode = 'reveal' | 'loop' | 'static';
export type WordmarkSize = 'sm' | 'md' | 'lg';

export interface WordmarkProps extends ViewProps {
  mode?: WordmarkMode | undefined;
  size?: WordmarkSize | undefined;
  byline?: boolean | undefined;
}

const MAX_FONT: Record<WordmarkSize, number> = { sm: 8, md: 12, lg: 16 };

const linear = (value: Animated.Value, toValue: number, duration: number) =>
  Animated.timing(value, { toValue, duration, easing: Easing.linear, useNativeDriver: false });

/** Fração (0..1) já descriptografada; `null` quando acabou (ou com reduzir movimento). */
function useDecryptProgress(active: boolean): number | null {
  const [progress, setProgress] = useState<number | null>(active ? 0 : null);
  useEffect(() => {
    if (!active) {
      return;
    }
    let timer: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled) {
        return;
      }
      if (reduced) {
        setProgress(null);
        return;
      }
      const start = Date.now();
      timer = setInterval(() => {
        const p = (Date.now() - start) / wordmarkMotion.decryptMs;
        setProgress(p >= 1 ? null : p);
        if (p >= 1) {
          clearInterval(timer);
        }
      }, wordmarkMotion.scrambleTickMs);
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);
  return progress;
}

/** Coluna durante a descriptografia: embaralhada à direita da frente, brilho logo atrás dela. */
function decryptColumn(text: string, col: number, progress: number, palette: Palette) {
  const x = columnX(col);
  if (x > progress) {
    return {
      text: [...text].map((ch) => (ch === ' ' || ch === '\n' ? ch : randomCipherChar())).join(''),
      color: palette.border,
    };
  }
  return { text, color: progress - x < wordmarkMotion.decryptBand ? palette.fg : palette.muted };
}

/** Cor de uma coluna fora da descriptografia: estática, no feixe (animada) ou em repouso. */
function columnColor(
  mode: WordmarkMode,
  sweeping: boolean,
  palette: Palette,
  sweepColor: Animated.AnimatedInterpolation<string> | undefined,
) {
  if (mode === 'static') {
    return palette.fg;
  }
  return sweeping && sweepColor ? sweepColor : palette.muted;
}

/**
 * Wordmark `my` / `rooms` em ASCII. Na intro é "descriptografado" (ciphertext → logo) e depois
 * o feixe corre da esquerda para a direita (`muted` → `fg` → `muted`). Respeita reduzir movimento.
 */
export function Wordmark({
  mode = 'loop',
  size = 'lg',
  byline = true,
  style,
  ...rest
}: WordmarkProps) {
  const palette = usePalette();
  const { width } = useWindowDimensions();
  const fontSize = fitFontSize(width - SCREEN_GUTTER * 2, MAX_FONT[size]);
  const lineHeight = Math.round(fontSize * 1.25);
  const progress = useDecryptProgress(mode === 'reveal');
  const decrypting = progress !== null;
  const sweep = useRef(new Animated.Value(0)).current;
  const bylineOpacity = useRef(new Animated.Value(mode === 'reveal' ? 0 : 1)).current;
  const [sweeping, setSweeping] = useState(false);

  useEffect(() => {
    if (mode === 'static' || decrypting) {
      return;
    }
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled) {
        return;
      }
      Animated.timing(bylineOpacity, {
        toValue: 1,
        duration: reduced ? 0 : 300,
        useNativeDriver: false,
      }).start();
      if (reduced) {
        return;
      }
      setSweeping(true);
      loop = Animated.loop(
        Animated.sequence([
          linear(sweep, 0, 0),
          linear(sweep, SWEEP_END, SWEEP_TRAVEL_MS),
          Animated.delay(SWEEP_PAUSE_MS),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [mode, decrypting, sweep, bylineOpacity]);

  const sweepColors = useMemo(
    () =>
      wordmarkColumns.map((_, col) => {
        const x = columnX(col);
        return sweep.interpolate({
          inputRange: [x, x + SWEEP_LEAD, x + SWEEP_LEAD + SWEEP_TAIL],
          outputRange: [palette.muted, palette.fg, palette.muted],
          extrapolate: 'clamp',
        });
      }),
    [palette, sweep],
  );

  const textStyle = { fontFamily: FONT.bold, fontSize, lineHeight };

  return (
    <View style={[{ alignItems: 'center', gap: spacing[4] }, style]} {...rest}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={brand.name}
        style={{ flexDirection: 'row' }}
      >
        {wordmarkColumns.map((text, col) => {
          if (decrypting) {
            const d = decryptColumn(text, col, progress, palette);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: colunas fixas da arte ASCII
              <Text key={col} style={[textStyle, { color: d.color }]}>
                {d.text}
              </Text>
            );
          }
          const color = columnColor(mode, sweeping, palette, sweepColors[col]);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: colunas fixas da arte ASCII
            <Animated.Text key={col} style={[textStyle, { color }]}>
              {text}
            </Animated.Text>
          );
        })}
      </View>
      {byline ? (
        <Animated.View style={{ opacity: bylineOpacity }}>
          <MonoText tone="muted" size="xs">
            {brand.byline}
          </MonoText>
        </Animated.View>
      ) : null}
    </View>
  );
}

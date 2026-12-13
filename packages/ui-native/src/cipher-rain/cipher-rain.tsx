import { cipherRain } from '@myrooms/design-tokens';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, useWindowDimensions, View } from 'react-native';
import { FONT, fontSize, usePalette } from '../foundations/theme';

/** Largura de um caractere `xs` da Space Mono (aprox.), para medir a faixa lateral. */
const CHAR_WIDTH = fontSize.xs * 0.62;

const LINE_HEIGHT = Math.round(fontSize.xs * 1.4);

function RainColumn({
  x,
  chars,
  durationMs,
  offset,
  height,
}: {
  x: number;
  chars: string;
  durationMs: number;
  offset: number;
  height: number;
}) {
  const palette = usePalette();
  const columnHeight = chars.length * LINE_HEIGHT;
  const fall = useRef(new Animated.Value(offset)).current;

  useEffect(() => {
    const firstLeg = Animated.timing(fall, {
      toValue: 1,
      duration: Math.round((1 - offset) * durationMs),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fall, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.timing(fall, {
          toValue: 1,
          duration: durationMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    const all = Animated.sequence([firstLeg, loop]);
    all.start();
    return () => all.stop();
  }, [fall, offset, durationMs]);

  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-columnHeight, height] });
  const text = chars.split('');
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: `${(x * 100).toFixed(2)}%`,
        top: 0,
        transform: [{ translateY }],
      }}
    >
      <Text
        style={{
          color: palette.border,
          fontFamily: FONT.regular,
          fontSize: fontSize.xs,
          lineHeight: LINE_HEIGHT,
          textAlign: 'center',
        }}
      >
        {`${text.slice(0, -1).join('\n')}\n`}
        <Text style={{ color: palette.muted }}>{text.at(-1)}</Text>
      </Text>
    </Animated.View>
  );
}

export interface CipherRainProps {
  /** Largura (pt) de cada faixa lateral onde a chuva cai — normalmente a margem da tela. */
  gutter: number;
  seed?: number | undefined;
}

/**
 * Fundo decorativo: chuva lenta de ciphertext só dentro das margens laterais, para nunca passar
 * por trás do conteúdo em telas estreitas. Native driver; some com "reduzir movimento".
 */
export function CipherRain({ gutter, seed = 7 }: CipherRainProps) {
  const { width, height } = useWindowDimensions();
  const cols = useMemo(() => {
    const band = Math.min(0.5, Math.max(0, (gutter - CHAR_WIDTH) / width));
    const perSide = Math.max(1, Math.floor((gutter - CHAR_WIDTH) / (CHAR_WIDTH * 1.6)));
    return cipherRain(perSide * 2, seed, band);
  }, [gutter, seed, width]);
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
  }, []);
  if (reduced) {
    return null;
  }
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' }}
    >
      {cols.map((col) => (
        <RainColumn key={`${col.x}-${col.chars}`} {...col} height={height} />
      ))}
    </View>
  );
}

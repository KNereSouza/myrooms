import {
  BACKDROP_COLS,
  type BackdropVariant,
  backdropMotion,
  cipherField,
  dotRows,
  type FieldSpark,
  gridRows,
} from '@myrooms/design-tokens';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, useWindowDimensions, View } from 'react-native';
import { CipherRain } from './cipher-rain';
import { FONT, fontSize, SCREEN_GUTTER, usePalette } from './theme';

/** Largura e altura de um caractere `xs` da Space Mono (aprox.), para posicionar o padrão. */
const CHAR_W = fontSize.xs * 0.62;
const LINE_H = Math.round(fontSize.xs * 1.25);

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

export interface BackdropProps {
  variant: BackdropVariant;
  /** Largura (pt) das faixas laterais de `field` e `rain`. Padrão: a margem das telas. */
  gutter?: number | undefined;
  seed?: number | undefined;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
  }, []);
  return reduced;
}

function useLoop(durationMs: number, delayMs: number, enabled: boolean) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delayMs),
        Animated.timing(value, {
          toValue: 1,
          duration: durationMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value, durationMs, delayMs, enabled]);
  return value;
}

/** Padrão centralizado e cortado nas bordas (pontos, grade). */
function Pattern({ rows, color }: { rows: string[]; color: string }) {
  const width = BACKDROP_COLS * CHAR_W;
  return (
    <View style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -width / 2, width }}>
      <Text style={{ color, fontFamily: FONT.regular, fontSize: fontSize.xs, lineHeight: LINE_H }}>
        {rows.join('\n')}
      </Text>
    </View>
  );
}

/** Caractere que acende (`muted`) por cima do campo, com opacidade animada no thread nativo. */
function Spark({ spark, ch, animate }: { spark: FieldSpark; ch: string; animate: boolean }) {
  const palette = usePalette();
  const t = useLoop(backdropMotion.sparkMs, spark.delayMs, animate);
  const opacity = t.interpolate({ inputRange: [0, 0.86, 0.93, 1], outputRange: [0, 0, 1, 0] });
  return (
    <Animated.Text
      style={{
        position: 'absolute',
        top: spark.row * LINE_H,
        [spark.side]: spark.col * CHAR_W,
        opacity,
        color: palette.muted,
        fontFamily: FONT.regular,
        fontSize: fontSize.xs,
        lineHeight: LINE_H,
      }}
    >
      {ch}
    </Animated.Text>
  );
}

/** Ciphertext estático nas duas margens, com alguns caracteres acendendo. */
function Field({ gutter, seed, animate }: { gutter: number; seed: number; animate: boolean }) {
  const palette = usePalette();
  const bandCols = Math.max(2, Math.floor(gutter / CHAR_W) - 1);
  const field = useMemo(() => cipherField(seed, bandCols, 80, 10), [seed, bandCols]);
  const text = {
    color: palette.border,
    fontFamily: FONT.regular,
    fontSize: fontSize.xs,
    lineHeight: LINE_H,
  };
  return (
    <>
      <Text style={[text, { position: 'absolute', top: 0, left: 0 }]}>{field.left.join('\n')}</Text>
      <Text style={[text, { position: 'absolute', top: 0, right: 0, textAlign: 'right' }]}>
        {field.right.join('\n')}
      </Text>
      {field.sparks.map((s) => {
        const lines = s.side === 'left' ? field.left : field.right;
        // A faixa direita é alinhada pela direita: a coluna conta a partir da borda.
        const col = s.side === 'right' ? bandCols - 1 - s.col : s.col;
        return (
          <Spark
            key={`${s.side}:${s.row}:${s.col}`}
            spark={{ ...s, col }}
            ch={lines[s.row]?.[s.col] ?? ''}
            animate={animate}
          />
        );
      })}
    </>
  );
}

/** Pontos + uma linha que varre a tela devagar, de cima para baixo. */
function Scan({ animate }: { animate: boolean }) {
  const palette = usePalette();
  const { height } = useWindowDimensions();
  const t = useLoop(backdropMotion.scanMs, 0, animate);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-LINE_H, height] });
  return (
    <>
      <Pattern rows={dotRows()} color={palette.border} />
      {animate ? (
        <Animated.Text
          numberOfLines={1}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            transform: [{ translateY }],
            color: palette.muted,
            fontFamily: FONT.regular,
            fontSize: fontSize.xs,
          }}
        >
          {'-'.repeat(120)}
        </Animated.Text>
      ) : null}
    </>
  );
}

/**
 * Fundo decorativo da marca (mesmas variantes do `@myrooms/ui`): `dots`, `grid`, `field`, `scan`,
 * `rain` ou `none`. Fica atrás do conteúdo e não recebe toques; animações respeitam
 * "reduzir movimento". Coloque como primeiro filho de uma tela com `flex: 1`.
 */
export function Backdrop({ variant, gutter = SCREEN_GUTTER, seed = 11 }: BackdropProps) {
  const palette = usePalette();
  const reduced = useReducedMotion();
  if (variant === 'none') {
    return null;
  }
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[FILL, { overflow: 'hidden' }]}
    >
      {variant === 'dots' ? <Pattern rows={dotRows()} color={palette.border} /> : null}
      {variant === 'grid' ? <Pattern rows={gridRows()} color={palette.border} /> : null}
      {variant === 'field' ? <Field gutter={gutter} seed={seed} animate={!reduced} /> : null}
      {variant === 'scan' ? <Scan animate={!reduced} /> : null}
      {variant === 'rain' ? <CipherRain gutter={gutter} seed={seed} /> : null}
    </View>
  );
}

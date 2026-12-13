import {
  type BackdropVariant,
  backdropGridSize,
  backdropMotion,
  cipherField,
  dotRows,
  gridRows,
  type PatternSpark,
  patternSparks,
} from '@myrooms/design-tokens';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Text, useWindowDimensions, View } from 'react-native';
import { CipherRain } from '../cipher-rain/cipher-rain';
import { FONT, fontSize, SCREEN_GUTTER, usePalette } from '../foundations/theme';
import { useReducedMotion } from '../foundations/use-reduced-motion';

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

/** Padrão centralizado e cortado nas bordas (pontos, grade), com brilhos esparsos. */
function Pattern({
  rows,
  cols,
  color,
  sparks,
  animate,
}: {
  rows: string[];
  cols: number;
  color: string;
  sparks: PatternSpark[];
  animate: boolean;
}) {
  const width = cols * CHAR_W;
  return (
    <View style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -width / 2, width }}>
      <Text style={{ color, fontFamily: FONT.regular, fontSize: fontSize.xs, lineHeight: LINE_H }}>
        {rows.join('\n')}
      </Text>
      {animate
        ? sparks.map((s) => (
            <Spark
              key={`${s.row}:${s.col}`}
              place={{ top: s.row * LINE_H, left: s.col * CHAR_W, delayMs: s.delayMs }}
              ch={s.glyph ?? rows[s.row]?.[s.col] ?? ''}
              animate={animate}
              cover={s.glyph !== null}
            />
          ))
        : null}
    </View>
  );
}

interface SparkPlace {
  top: number;
  left?: number;
  right?: number;
  delayMs: number;
}

/**
 * Caractere que acende (`muted`) por cima do padrão, com opacidade animada no thread nativo. Com
 * `cover`, a letra aparece cobrindo o ponto que está embaixo.
 */
function Spark({
  place,
  ch,
  animate,
  cover = false,
}: {
  place: SparkPlace;
  ch: string;
  animate: boolean;
  cover?: boolean;
}) {
  const palette = usePalette();
  const t = useLoop(backdropMotion.sparkMs, place.delayMs, animate);
  const opacity = t.interpolate({ inputRange: [0, 0.86, 0.93, 1], outputRange: [0, 0, 1, 0] });
  const { delayMs: _delay, ...position } = place;
  return (
    <Animated.Text
      style={{
        position: 'absolute',
        ...position,
        opacity,
        color: palette.muted,
        backgroundColor: cover ? palette.bg : undefined,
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
            place={{ top: s.row * LINE_H, [s.side]: col * CHAR_W, delayMs: s.delayMs }}
            ch={lines[s.row]?.[s.col] ?? ''}
            animate={animate}
          />
        );
      })}
    </>
  );
}

/** Pontos + uma linha que varre a tela devagar, de cima para baixo. */
function Scan({
  rows,
  cols,
  sparks,
  animate,
}: {
  rows: string[];
  cols: number;
  sparks: PatternSpark[];
  animate: boolean;
}) {
  const palette = usePalette();
  const { height } = useWindowDimensions();
  const t = useLoop(backdropMotion.scanMs, 0, animate);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-LINE_H, height] });
  return (
    <>
      <Pattern rows={rows} cols={cols} color={palette.border} sparks={sparks} animate={animate} />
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
  const { width, height } = useWindowDimensions();
  const { cols, rows } = backdropGridSize({
    width,
    height,
    charWidth: CHAR_W,
    lineHeight: LINE_H,
  });
  const dots = useMemo(() => dotRows(cols, rows), [cols, rows]);
  const grid = useMemo(() => gridRows(cols, rows), [cols, rows]);
  // Sem letras: no celular um caractere solto sobre o ponto parece defeito (glyphShare 0).
  const dotSparks = useMemo(() => patternSparks(dots, seed, 36, 0), [dots, seed]);
  const gridSparks = useMemo(() => patternSparks(grid, seed, 36, 0), [grid, seed]);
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
      {variant === 'dots' ? (
        <Pattern
          rows={dots}
          cols={cols}
          color={palette.border}
          sparks={dotSparks}
          animate={!reduced}
        />
      ) : null}
      {variant === 'grid' ? (
        <Pattern
          rows={grid}
          cols={cols}
          color={palette.border}
          sparks={gridSparks}
          animate={!reduced}
        />
      ) : null}
      {variant === 'field' ? <Field gutter={gutter} seed={seed} animate={!reduced} /> : null}
      {variant === 'scan' ? (
        <Scan rows={dots} cols={cols} sparks={dotSparks} animate={!reduced} />
      ) : null}
      {variant === 'rain' ? <CipherRain gutter={gutter} seed={seed} /> : null}
    </View>
  );
}

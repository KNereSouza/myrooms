import { motion } from '@myrooms/design-tokens';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { MonoText } from './mono-text';
import { FONT, fontSize, usePalette } from './theme';

/** Cursor `_` piscando. Decorativo. */
export function Cursor() {
  const palette = usePalette();
  const blink = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced) {
        return;
      }
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(blink, {
            toValue: 0,
            duration: 0,
            delay: motion.cursorBlink,
            useNativeDriver: true,
          }),
          Animated.timing(blink, {
            toValue: 1,
            duration: 0,
            delay: motion.cursorBlink,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    });
    return () => loop?.stop();
  }, [blink]);
  return (
    <Animated.Text
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        opacity: blink,
        color: palette.muted,
        fontFamily: FONT.regular,
        fontSize: fontSize.sm,
      }}
    >
      _
    </Animated.Text>
  );
}

/** Carregando: `> texto_`. */
export function Loading({ label }: { label?: string | undefined }) {
  return (
    <MonoText
      tone="muted"
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'carregando'}
    >
      {'> '}
      {label ?? ''}
      <Cursor />
    </MonoText>
  );
}

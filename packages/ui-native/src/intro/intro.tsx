import { wordmarkMotion } from '@myrooms/design-tokens';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable } from 'react-native';
import { CipherRain } from '../cipher-rain/cipher-rain';
import { SCREEN_GUTTER, spacing, usePalette } from '../foundations/theme';
import { Loading } from '../loading/loading';
import { Wordmark } from '../wordmark/wordmark';

export interface IntroProps {
  onDone: () => void;
  /** Ex.: sessão carregada. Enquanto `false`, segura em `> conectando..._`. */
  ready?: boolean | undefined;
}

/**
 * Entrada: o logo é descriptografado sobre a chuva de ciphertext e a intro segue sozinha. Toque
 * para pular.
 */
export function Intro({ onDone, ready = true }: IntroProps) {
  const palette = usePalette();
  const [elapsed, setElapsed] = useState(false);
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      timer = setTimeout(() => setElapsed(true), reduced ? 300 : wordmarkMotion.introMs);
    });
    return () => clearTimeout(timer);
  }, []);

  const finish = () => {
    if (!ready || done.current) {
      return;
    }
    done.current = true;
    onDoneRef.current();
  };

  useEffect(() => {
    if (elapsed && ready && !done.current) {
      done.current = true;
      onDoneRef.current();
    }
  }, [elapsed, ready]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="pular introdução"
      onPress={finish}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing[8],
        backgroundColor: palette.bg,
        paddingHorizontal: SCREEN_GUTTER,
      }}
    >
      <CipherRain gutter={SCREEN_GUTTER} />
      <Wordmark mode="reveal" size="lg" />
      {elapsed && !ready ? <Loading label="conectando" /> : null}
    </Pressable>
  );
}

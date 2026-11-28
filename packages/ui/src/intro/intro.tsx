import { wordmarkMotion } from '@myrooms/design-tokens';
import { type HTMLAttributes, useEffect, useRef, useState } from 'react';
import { CipherRain } from '../cipher-rain/cipher-rain';
import { cx } from '../lib/cx';
import { Loading } from '../loading/loading';
import { Wordmark } from '../wordmark/wordmark';

export interface IntroProps extends HTMLAttributes<HTMLElement> {
  /** Chamado uma vez, quando a intro termina (ou é pulada) e `ready` é `true`. */
  onDone: () => void;
  /** Ex.: sessão já carregada. Enquanto `false`, a intro segura em `> conectando..._`. */
  ready?: boolean | undefined;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Tela de entrada: o logo é descriptografado sobre a chuva de ciphertext, aparece `by kneresz`
 * e a intro segue sozinha.
 * Qualquer tecla ou clique pula (quando `ready`). Com reduced-motion, é quase instantânea.
 */
export function Intro({ onDone, ready = true, className, ...rest }: IntroProps) {
  const [elapsed, setElapsed] = useState(false);
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const ms = prefersReducedMotion() ? 300 : wordmarkMotion.introMs;
    const timer = setTimeout(() => setElapsed(true), ms);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const finish = () => {
      if (!ready || done.current) {
        return;
      }
      done.current = true;
      onDoneRef.current();
    };
    if (elapsed) {
      finish();
    }
    window.addEventListener('keydown', finish);
    window.addEventListener('pointerdown', finish);
    return () => {
      window.removeEventListener('keydown', finish);
      window.removeEventListener('pointerdown', finish);
    };
  }, [elapsed, ready]);

  return (
    <main
      className={cx(
        'relative flex min-h-screen flex-col items-center justify-center gap-8 overflow-hidden bg-bg px-10',
        className,
      )}
      {...rest}
    >
      <CipherRain />
      <Wordmark mode="reveal" size="lg" className="relative" />
      {elapsed && !ready ? <Loading label="conectando..." className="relative" /> : null}
    </main>
  );
}

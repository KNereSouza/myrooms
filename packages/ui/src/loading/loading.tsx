import { LOADING_LABEL, loadingFrame, loadingMotion } from '@myrooms/design-tokens';
import { type HTMLAttributes, useEffect, useState } from 'react';
import { cx } from '../lib/cx';
import { useReducedMotion } from '../lib/use-reduced-motion';

export interface LoadingProps extends HTMLAttributes<HTMLParagraphElement> {
  /** Texto sem os pontos (`conectando`): eles são animados. Padrão: `carregando`. */
  label?: string | undefined;
}

/**
 * Estado de carregamento da marca: `> carregando...`. Os pontos repetem e, de tempos em tempos, o
 * texto cifra e decifra. Sem spinner, sem skeleton. Com reduzir movimento, fica `carregando...`.
 */
export function Loading({ label = LOADING_LABEL, className, ...rest }: LoadingProps) {
  const reduced = useReducedMotion();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduced) {
      return;
    }
    const id = setInterval(() => setTick((t) => t + 1), loadingMotion.tickMs);
    return () => clearInterval(id);
  }, [reduced]);

  const frame = reduced ? { text: label, dots: '...' } : loadingFrame(label, tick);
  return (
    <p
      role="status"
      aria-live="polite"
      className={cx('font-mono text-sm text-muted', className)}
      {...rest}
    >
      <span className="sr-only">{`${label}...`}</span>
      <span aria-hidden="true">
        {'> '}
        {frame.text}
        <span className="inline-block w-[3ch] text-left">{frame.dots}</span>
      </span>
    </p>
  );
}

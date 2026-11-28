import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

/** Cursor `_` piscando (530 ms). Decorativo. */
export function Cursor({ className }: { className?: string | undefined }) {
  return (
    <span aria-hidden="true" className={cx('animate-blink', className)}>
      _
    </span>
  );
}

export interface LoadingProps extends HTMLAttributes<HTMLParagraphElement> {
  /** Texto opcional depois do prompt (`> conectando..._`). Sem texto: `> _`. */
  label?: string | undefined;
}

/** Estado de carregamento da marca: `> _`. Sem spinner, sem skeleton. */
export function Loading({ label, className, ...rest }: LoadingProps) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cx('font-mono text-sm text-muted', className)}
      {...rest}
    >
      <span aria-hidden="true">&gt; </span>
      {label ?? <span className="sr-only">carregando</span>}
      <Cursor />
    </p>
  );
}

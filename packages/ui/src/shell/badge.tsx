import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Texto já formatado (`3`, `99+`). Vazio ou `null` não renderiza nada. */
  label: string | null | undefined;
}

/** Contador ao lado de um destino: `[3]`, na cor `notify` (sempre com o número: a cor não vai sozinha). */
export function Badge({ label, className, ...rest }: BadgeProps) {
  if (!label) {
    return null;
  }
  return (
    <span className={cx('text-xs text-notify', className)} {...rest}>
      {`[${label}]`}
    </span>
  );
}

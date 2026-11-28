import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export type TerminalTone = 'muted' | 'fg' | 'danger' | 'ok';

export interface TerminalLineProps extends HTMLAttributes<HTMLParagraphElement> {
  children: ReactNode;
  /** `>` para mensagens/status (padrão); `$` para uma linha de "shell". */
  prefix?: '>' | '$' | undefined;
  tone?: TerminalTone | undefined;
}

const TONE: Record<TerminalTone, string> = {
  muted: 'text-muted',
  fg: 'text-fg',
  danger: 'text-danger',
  ok: 'text-ok',
};

/**
 * Linha com prefixo de terminal: `> mensagem`. É o padrão para status, erros, vazio e
 * carregamento — sem toast, sem alerta, sem ícone. Para erros anunciados, passe `role="alert"`.
 */
export function TerminalLine({
  children,
  prefix = '>',
  tone = 'muted',
  className,
  ...rest
}: TerminalLineProps) {
  return (
    <p className={cx('font-mono text-xs', TONE[tone], className)} {...rest}>
      <span aria-hidden="true">{prefix} </span>
      {children}
    </p>
  );
}

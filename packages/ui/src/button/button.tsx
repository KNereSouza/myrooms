import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export type ButtonVariant = 'bordered' | 'link';
export type ButtonTone = 'default' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Rótulo em minúsculas, de preferência um verbo (`entrar`, `sair da sala`). */
  children: ReactNode;
  /** `bordered` para ações primárias; `link` para nav e ações secundárias inline. */
  variant?: ButtonVariant | undefined;
  /** `danger` só para ações destrutivas (sair/encerrar chamada, excluir). */
  tone?: ButtonTone | undefined;
  size?: ButtonSize | undefined;
  /** Envolve o rótulo em `[ ]` — a gramática de botões da marca. Padrão: `true`. */
  brackets?: boolean | undefined;
}

const TONE: Record<ButtonVariant, Record<ButtonTone, string>> = {
  bordered: {
    default:
      'border-border text-muted hover:border-fg hover:text-fg focus-visible:border-fg focus-visible:text-fg',
    danger: 'border-border text-danger hover:border-danger focus-visible:border-danger',
  },
  link: {
    default: 'text-muted hover:text-fg focus-visible:text-fg',
    danger: 'text-danger',
  },
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'text-xs',
  md: 'text-sm',
};

const PADDING: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5',
  md: 'px-4 py-2',
};

/**
 * Botão de colchetes: `[verbo]`. Sem ícone, raio ou escala. O fundo é `bg` translúcido com blur do que
 * está atrás (`bordered`), para dar solidez. Idle `muted` sobre borda `border`; hover/foco trocam
 * texto e borda para `fg`.
 */
export function Button({
  children,
  variant = 'bordered',
  tone = 'default',
  size = 'md',
  brackets = true,
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex cursor-pointer items-center justify-center whitespace-nowrap font-mono lowercase transition-colors outline-none',
        'disabled:cursor-default disabled:opacity-30 disabled:pointer-events-none',
        variant === 'bordered' && cx('border bg-bg/60 backdrop-blur-md', PADDING[size]),
        variant === 'link' && 'focus-visible:underline underline-offset-4',
        SIZE[size],
        TONE[variant][tone],
        className,
      )}
      {...rest}
    >
      {brackets ? <>[{children}]</> : children}
    </button>
  );
}

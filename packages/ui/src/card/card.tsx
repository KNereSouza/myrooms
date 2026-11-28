import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** `box`: hairline em volta (padrão). `stripe`: faixa de 2px à esquerda, para listas. */
  variant?: 'box' | 'stripe' | undefined;
  /** Destaca o card (borda `fg`) — ex.: participante falando, item selecionado. */
  active?: boolean | undefined;
}

/** Caixa com hairline e padding `space-4`. Sem fundo, sombra, raio ou barra de título. */
export function Card({ variant = 'box', active = false, className, ...rest }: CardProps) {
  return (
    <div
      className={cx(
        'transition-colors',
        variant === 'box' ? 'border p-4' : 'border-l-2 pl-4',
        active ? 'border-fg' : 'border-border',
        className,
      )}
      {...rest}
    />
  );
}

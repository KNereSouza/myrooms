import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface HeadingProps extends Omit<HTMLAttributes<HTMLHeadingElement>, 'prefix'> {
  children: ReactNode;
  /** Nível semântico (`h1`–`h3`). */
  level?: 1 | 2 | 3 | undefined;
  /** Prefixo visível estilo Markdown: um `#` fino e translúcido. `null` remove. */
  prefix?: string | null | undefined;
}

const SIZE = { 1: 'text-xl', 2: 'text-lg', 3: 'text-base' } as const;

/**
 * Título com um `#` fino e translúcido antes: `# salas`. Só para títulos e subtítulos (o que é
 * estritamente mais importante); o nível muda apenas o tamanho da fonte. Texto minúsculo e em negrito.
 */
export function Heading({ children, level = 2, prefix = '#', className, ...rest }: HeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <Tag
      className={cx('font-mono font-bold lowercase leading-tight text-fg', SIZE[level], className)}
      {...rest}
    >
      {prefix ? (
        <span aria-hidden="true" className="font-normal opacity-40">
          {prefix}{' '}
        </span>
      ) : null}
      {children}
    </Tag>
  );
}

import type { MonoTextProps } from './mono-text';
import { MonoText } from './mono-text';

export interface HeadingProps extends Omit<MonoTextProps, 'bold' | 'size'> {
  level?: 1 | 2 | 3 | undefined;
  prefix?: string | null | undefined;
}

const SIZE = { 1: 'xl', 2: 'lg', 3: 'base' } as const;

/** Título de seção: `## salas`. */
export function Heading({ level = 2, prefix = '##', children, ...rest }: HeadingProps) {
  return (
    <MonoText bold size={SIZE[level]} accessibilityRole="header" {...rest}>
      {prefix ? `${prefix} ` : null}
      {children}
    </MonoText>
  );
}

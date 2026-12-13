import type { MonoTextProps } from '../foundations/mono-text';
import { MonoText } from '../foundations/mono-text';

export interface HeadingProps extends Omit<MonoTextProps, 'bold' | 'size'> {
  level?: 1 | 2 | 3 | undefined;
  /** Prefixo visível: um `#` fino e translúcido. `null` remove. */
  prefix?: string | null | undefined;
}

const SIZE = { 1: 'xl', 2: 'lg', 3: 'base' } as const;

/**
 * Título com um `#` fino e translúcido antes: `# salas`. Só para títulos e subtítulos; o nível muda
 * apenas o tamanho da fonte.
 */
export function Heading({ level = 2, prefix = '#', children, ...rest }: HeadingProps) {
  return (
    <MonoText bold size={SIZE[level]} accessibilityRole="header" {...rest}>
      {prefix ? (
        <MonoText size={SIZE[level]} style={{ opacity: 0.4 }}>
          {`${prefix} `}
        </MonoText>
      ) : null}
      {children}
    </MonoText>
  );
}

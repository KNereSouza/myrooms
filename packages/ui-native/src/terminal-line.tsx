import type { MonoTextProps } from './mono-text';
import { MonoText } from './mono-text';

export interface TerminalLineProps extends Omit<MonoTextProps, 'tone'> {
  tone?: 'muted' | 'fg' | 'danger' | 'ok' | undefined;
  prefix?: '>' | '$' | undefined;
}

/** `> mensagem`: status, erro, vazio e carregamento. */
export function TerminalLine({
  tone = 'muted',
  prefix = '>',
  children,
  size = 'xs',
  ...rest
}: TerminalLineProps) {
  return (
    <MonoText tone={tone} size={size} {...rest}>
      {`${prefix} `}
      {children}
    </MonoText>
  );
}

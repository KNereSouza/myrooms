import type { MonoTextProps } from '../foundations/mono-text';
import { MonoText } from '../foundations/mono-text';
import { fontSize } from '../foundations/theme';
import { useTypewriter } from '../foundations/use-typewriter';

export interface TerminalLineProps extends Omit<MonoTextProps, 'tone'> {
  tone?: 'muted' | 'fg' | 'danger' | 'ok' | undefined;
  prefix?: '>' | '$' | undefined;
  /**
   * Texto "digitado" rapidamente. Padrão: ligado em `danger` e `ok` (erros e confirmações), que já
   * nascem coloridos e escrevem a mensagem. Só vale para texto simples.
   */
  typing?: boolean | undefined;
}

/** Texto digitado; o leitor de tela recebe a mensagem inteira. */
function TypedText({ text }: { text: string }) {
  return <>{useTypewriter(text, true)}</>;
}

/** `> mensagem`: status, erro, vazio e carregamento. Erros e confirmações são digitados. */
export function TerminalLine({
  tone = 'muted',
  prefix = '>',
  typing = tone === 'danger' || tone === 'ok',
  children,
  size = 'xs',
  style,
  ...rest
}: TerminalLineProps) {
  const text = typeof children === 'string' ? children : null;
  const typed = typing && text !== null;
  return (
    <MonoText
      tone={tone}
      size={size}
      accessibilityLabel={typed ? `${prefix} ${text}` : undefined}
      style={[{ lineHeight: Math.round(fontSize[size] * 1.6) }, style]}
      {...rest}
    >
      {`${prefix} `}
      {typed ? <TypedText text={text} /> : children}
    </MonoText>
  );
}

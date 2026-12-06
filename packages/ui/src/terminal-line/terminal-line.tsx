import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';
import { useTypewriter } from '../lib/use-typewriter';

export type TerminalTone = 'muted' | 'fg' | 'danger' | 'ok';

export interface TerminalLineProps extends HTMLAttributes<HTMLParagraphElement> {
  children: ReactNode;
  /** `>` para mensagens/status (padrão); `$` para uma linha de "shell". */
  prefix?: '>' | '$' | undefined;
  tone?: TerminalTone | undefined;
  /**
   * Texto "digitado" rapidamente. Padrão: ligado em `danger` e `ok` (erros e confirmações), que
   * já nascem coloridos e escrevem a mensagem. Só vale para texto simples.
   */
  typing?: boolean | undefined;
}

const TONE: Record<TerminalTone, string> = {
  muted: 'text-muted',
  fg: 'text-fg',
  danger: 'text-danger',
  ok: 'text-ok',
};

/** Texto digitado: leitores de tela recebem a mensagem inteira, sem esperar. */
function TypedText({ text }: { text: string }) {
  const shown = useTypewriter(text, true);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{shown}</span>
    </>
  );
}

/**
 * Linha com prefixo de terminal: `> mensagem`. É o padrão para status, erros, vazio e
 * carregamento: sem toast, sem alerta, sem ícone. Para erros anunciados, passe `role="alert"`.
 * Erros e confirmações aparecem na cor na hora e a mensagem é digitada.
 */
export function TerminalLine({
  children,
  prefix = '>',
  tone = 'muted',
  typing = tone === 'danger' || tone === 'ok',
  className,
  ...rest
}: TerminalLineProps) {
  return (
    <p className={cx('font-mono text-xs leading-relaxed', TONE[tone], className)} {...rest}>
      <span aria-hidden="true">{prefix} </span>
      {typing && typeof children === 'string' ? <TypedText text={children} /> : children}
    </p>
  );
}

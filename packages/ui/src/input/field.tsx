import type { ReactNode } from 'react';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface FieldChromeProps {
  id: string;
  label?: ReactNode | undefined;
  hint?: ReactNode | undefined;
  error?: ReactNode | undefined;
  children: ReactNode;
}

/** Rótulo + controle + dica/erro. Interno: usado por `Input` e `TextArea`. */
export function FieldChrome({ id, label, hint, error, children }: FieldChromeProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label htmlFor={id} className="text-xs lowercase text-muted">
          {label}
        </label>
      ) : null}
      {children}
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

/** Linha abaixo do campo: o erro (`danger`, anunciado) tem prioridade sobre a dica. */
function FieldMessage({ id, error, hint }: Pick<FieldChromeProps, 'id' | 'error' | 'hint'>) {
  if (error) {
    return (
      <TerminalLine id={`${id}-error`} tone="danger" role="alert">
        {error}
      </TerminalLine>
    );
  }
  if (hint) {
    return <TerminalLine id={`${id}-hint`}>{hint}</TerminalLine>;
  }
  return null;
}

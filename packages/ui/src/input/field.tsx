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
      {error ? (
        <TerminalLine id={`${id}-error`} tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : hint ? (
        <TerminalLine id={`${id}-hint`}>{hint}</TerminalLine>
      ) : null}
    </div>
  );
}

export function describedBy(id: string, error: unknown, hint: unknown): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

export const CONTROL_CLASS =
  'w-full bg-transparent border border-border px-3 py-2 font-mono text-sm text-fg outline-none transition-colors ' +
  'placeholder:text-muted/50 hover:border-muted focus:border-fg ' +
  'aria-invalid:border-danger disabled:opacity-30 disabled:cursor-default';

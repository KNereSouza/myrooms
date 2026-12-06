/** Classes e helpers compartilhados por `Input` e `TextArea`. */

export function describedBy(id: string, error: unknown, hint: unknown): string | undefined {
  if (error) {
    return `${id}-error`;
  }
  if (hint) {
    return `${id}-hint`;
  }
  return undefined;
}

export const CONTROL_CLASS =
  'w-full bg-bg/60 backdrop-blur-md border border-border px-3 py-2 font-mono text-sm text-fg outline-none transition-colors ' +
  'placeholder:text-muted/50 hover:border-muted focus:border-fg ' +
  'aria-invalid:border-danger disabled:opacity-30 disabled:cursor-default';

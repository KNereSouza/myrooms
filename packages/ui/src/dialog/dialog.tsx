import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cx } from '../lib/cx';

export interface DialogProps {
  open: boolean;
  /** Chamado em Esc, clique no backdrop ou quando o consumidor quiser fechar. */
  onClose: () => void;
  /** Título curto em minúsculas, mostrado na barra superior. */
  title: ReactNode;
  children?: ReactNode;
  /** Botões do rodapé, alinhados à direita (secundário antes do primário). */
  actions?: ReactNode;
  className?: string | undefined;
}

/**
 * Modal baseado em `<dialog>` nativo (foco preso, Esc e top layer do navegador).
 * Hairline, fundo `bg`, backdrop `bg` a 80%, sem sombra e sem animação.
 */
export function Dialog({ open, onClose, title, children, actions, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    if (open && !el.open) {
      el.showModal();
    }
    if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop fecha no clique; Esc via `cancel`
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className={cx(
        'm-auto w-full max-w-[calc(100vw-2rem)] border border-border bg-bg p-0 text-fg sm:max-w-sm',
        'backdrop:bg-bg/80',
        className,
      )}
    >
      <div className="border-b border-border px-4 py-3">
        <h2 id={titleId} className="text-sm font-bold lowercase">
          {title}
        </h2>
      </div>
      <div className="space-y-4 px-4 py-4">
        {children ? <div className="text-xs text-muted">{children}</div> : null}
        {actions ? <div className="flex justify-end gap-3">{actions}</div> : null}
      </div>
    </dialog>
  );
}

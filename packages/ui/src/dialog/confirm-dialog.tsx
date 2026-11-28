import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Dialog } from './dialog';

export interface ConfirmDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Rótulo da ação. Padrão: `confirmar`. */
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  /** `danger` para ações destrutivas. Padrão: `danger`. */
  tone?: 'default' | 'danger' | undefined;
  /** Exige digitar este texto para liberar a ação (ex.: nome da sala ao excluir). */
  requireText?: string | undefined;
}

/**
 * Confirmação de ação irreversível. Com `requireText`, segue o padrão "digite X para confirmar".
 */
export function ConfirmDialog({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel = 'confirmar',
  cancelLabel = 'cancelar',
  tone = 'danger',
  requireText,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');
  const canConfirm = requireText === undefined || typed === requireText;

  useEffect(() => {
    if (!open) {
      setTyped('');
    }
  }, [open]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (canConfirm) {
      onConfirm();
    }
  }

  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      <form onSubmit={submit} className="space-y-4">
        {description ? <p>{description}</p> : null}
        {requireText === undefined ? null : (
          <Input
            label={
              <>
                digite <span className="font-bold text-fg">{requireText}</span> para confirmar
              </>
            }
            placeholder={requireText}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
        )}
        <div className="flex justify-end gap-3">
          <Button size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button size="sm" type="submit" tone={tone} disabled={!canConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

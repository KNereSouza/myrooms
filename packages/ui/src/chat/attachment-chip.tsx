import { Button } from '../button/button';

export interface AttachmentChipProps {
  name: string;
  /** "2,3 MB", já pronto. */
  sizeLabel: string;
  /** Tira o arquivo escolhido (antes de enviar). */
  onRemove: () => void;
  /** Enquanto envia não dá para tirar. */
  disabled?: boolean | undefined;
}

/**
 * A etiqueta do arquivo escolhido, acima do campo do compositor: `[arquivo] nome · 2,3 MB [x]`. O
 * nome é texto e corta no fim; o `[x]` tem rótulo com o nome do arquivo.
 */
export function AttachmentChip({ name, sizeLabel, onRemove, disabled }: AttachmentChipProps) {
  return (
    <div className="flex min-w-0 items-center gap-2 self-start border border-border px-2 py-1 text-xs">
      <span className="shrink-0 text-muted">[arquivo]</span>
      <span className="min-w-0 truncate text-fg" title={name}>
        {name}
      </span>
      <span className="shrink-0 text-muted">{`· ${sizeLabel}`}</span>
      <Button
        variant="link"
        size="sm"
        aria-label={`x: tirar o arquivo ${name}`}
        disabled={disabled}
        onClick={onRemove}
        className="shrink-0"
      >
        x
      </Button>
    </div>
  );
}

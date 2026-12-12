import { Button } from '../button/button';
import { cx } from '../lib/cx';

/** `idle`: só o cartão (o arquivo não foi baixado); o resto acompanha o download. */
export type AttachmentTransfer = 'idle' | 'downloading' | 'ready' | 'failed';

export interface AttachmentItem {
  /** Sempre texto: nunca vira link nem HTML. */
  name: string;
  /** "2,3 MB", já pronto. */
  sizeLabel: string;
  /** Os metadados não abriram: o cartão vira `[anexo ilegível]`. */
  unreadable?: boolean | undefined;
  transfer: AttachmentTransfer;
  /** Só em `failed`: o motivo, na voz da marca. */
  error?: string | undefined;
}

export interface AttachmentCardProps {
  attachment: AttachmentItem;
  /** As próprias ficam com a borda `fg`, como o balão. */
  mine: boolean;
  /** Só depois de a mensagem ser enviada (enquanto envia, não há o que baixar). */
  canDownload: boolean;
  onDownload: () => void;
}

/**
 * Anexo na conversa: `[arquivo] nome · 2,3 MB` e a ação. O estado (`baixando...`, `pronto`,
 * `[falhou]`) é sempre texto, nunca só cor. Nome longo corta no fim (o nome inteiro fica no `title`).
 */
export function AttachmentCard({ attachment, mine, canDownload, onDownload }: AttachmentCardProps) {
  const box = cx(
    'm-0 flex max-w-[85%] min-w-0 flex-col gap-1 border px-3 py-2 text-left text-sm',
    mine ? 'border-fg text-fg' : 'border-border text-fg',
  );
  if (attachment.unreadable) {
    return (
      <div className={cx(box, 'text-muted')}>
        <span>[anexo ilegível]</span>
      </div>
    );
  }
  const { name, sizeLabel, transfer, error } = attachment;
  return (
    // biome-ignore lint/a11y/useSemanticElements: o grupo precisa de nome acessível e o `fieldset` traria estilo de formulário
    <div role="group" aria-label={`anexo: ${name}`} className={box}>
      <p className="m-0 flex min-w-0 gap-2">
        <span className="shrink-0 text-muted">[arquivo]</span>
        <span className="min-w-0 truncate" title={name}>
          {name}
        </span>
        <span className="shrink-0 text-muted">{`· ${sizeLabel}`}</span>
      </p>
      {transfer === 'downloading' ? (
        <span role="status" className="text-xs text-muted">
          baixando...
        </span>
      ) : null}
      {transfer === 'ready' ? (
        <span role="status" className="text-xs text-muted">
          pronto
        </span>
      ) : null}
      {transfer === 'failed' ? (
        <span role="alert" className="flex flex-wrap items-center gap-x-2 text-xs">
          <span className="text-danger">[falhou]</span>
          {error ? <span className="text-muted">{error}</span> : null}
        </span>
      ) : null}
      {canDownload && transfer !== 'downloading' ? (
        <Button
          variant="link"
          size="sm"
          className="self-start"
          aria-label={transfer === 'failed' ? `tentar de novo: baixar ${name}` : `baixar ${name}`}
          onClick={onDownload}
        >
          {transfer === 'failed' ? 'tentar de novo' : 'baixar'}
        </Button>
      ) : null}
    </div>
  );
}

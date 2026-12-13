import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';

export interface ScreenSource {
  id: string;
  /** Sempre texto: o nome da tela ou da janela. */
  name: string;
  kind: 'screen' | 'window';
  /** Miniatura (data URL); decorativa, o nome em texto é o rótulo. */
  thumbnail: string;
}

export interface ScreenSourcePickerProps {
  open: boolean;
  sources: ScreenSource[];
  /** Ainda procurando as telas e janelas. */
  loading?: boolean | undefined;
  onPick: (id: string) => void;
  onCancel: () => void;
}

const KIND_LABEL = { screen: 'tela', window: 'janela' } as const;

/** Seletor de tela ou janela do desktop: miniatura e **nome em texto**; `[cancelar]` não é erro. */
export function ScreenSourcePicker({
  open,
  sources,
  loading = false,
  onPick,
  onCancel,
}: ScreenSourcePickerProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title="compartilhar a tela"
      className="sm:max-w-2xl"
      actions={
        <Button size="sm" onClick={onCancel}>
          cancelar
        </Button>
      }
    >
      {loading ? <p className="m-0">procurando telas e janelas...</p> : null}
      {!loading && sources.length === 0 ? (
        <p className="m-0">nenhuma tela ou janela encontrada.</p>
      ) : null}
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0">
        {sources.map((source) => (
          <li key={source.id} className="m-0 list-none">
            <button
              type="button"
              onClick={() => onPick(source.id)}
              className="flex w-full cursor-pointer flex-col gap-2 border border-border bg-bg p-2 text-left text-fg outline-none hover:border-fg focus-visible:border-fg"
            >
              <img src={source.thumbnail} alt="" className="aspect-video w-full object-contain" />
              <span className="min-w-0 truncate text-xs" title={source.name}>
                {source.name}
              </span>
              <span className="text-2xs text-muted">{KIND_LABEL[source.kind]}</span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

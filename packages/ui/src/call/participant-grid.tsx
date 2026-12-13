import type { CSSProperties, ReactNode } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { cx } from '../lib/cx';
import { splitFeatured } from './call-format';

export interface ParticipantItem {
  id: string;
  name: string;
  /** Sou eu: o nome ganha `você`. */
  self: boolean;
  /** O estado completo em texto (`microfone ligado · câmera desligada · falando`): nome acessível. */
  statusText: string;
  speaking: boolean;
  /** Microfone desligado: o quadro mostra `mudo`. */
  muted: boolean;
  /** A mídia dele não decifra: o quadro mostra o texto e **nunca** a imagem. */
  keyless: boolean;
  /** O vídeo ou a tela (um `<video>` do app). Sem ele, o quadro mostra o avatar. */
  media?: ReactNode | undefined;
}

export interface ParticipantGridProps {
  participants: ParticipantItem[];
  /** Quem está compartilhando a tela: o quadro dele vira o palco. */
  featuredId?: string | undefined;
  /**
   * Lado, em px, dos quadrados 1:1 (o app calcula com `fitSquares` sobre a área medida). Sem ele, os
   * quadros ficam com o lado padrão pela classe.
   */
  tileSize?: number | undefined;
}

/** Lado dos quadrados da faixa embaixo do palco (item 80). */
const STRIP_SIDE = 128;

function Tile({
  item,
  side,
  featured = false,
}: {
  item: ParticipantItem;
  /** `undefined` e `featured`: o quadro enche o espaço; `undefined` sozinho: lado padrão. */
  side?: number | undefined;
  featured?: boolean;
}) {
  const style: CSSProperties | undefined =
    side === undefined ? undefined : { width: `${side}px`, height: `${side}px` };
  return (
    <li
      data-tile="true"
      data-featured={featured ? 'true' : undefined}
      aria-label={`${item.name}${item.self ? ' (você)' : ''}: ${item.statusText}`}
      style={style}
      className={cx(
        'relative m-0 flex list-none items-center justify-center overflow-hidden border p-0',
        item.speaking ? 'border-fg' : 'border-border',
        featured ? 'h-full w-full' : side === undefined && 'aspect-square w-48',
      )}
    >
      {item.media && !item.keyless ? (
        <div className="absolute inset-0 flex items-center justify-center">{item.media}</div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <AsciiAvatar seed={item.id} size="lg" active={item.speaking} />
          {item.keyless ? <span className="text-xs text-muted">sem chave</span> : null}
        </div>
      )}
      <p className="absolute inset-x-0 bottom-0 m-0 flex items-center gap-2 truncate bg-bg/70 px-2 py-1 text-xs text-fg">
        <span className="truncate">
          {item.name}
          {item.self ? <span className="text-muted"> · você</span> : null}
        </span>
        {item.muted ? <span className="shrink-0 text-muted">mudo</span> : null}
      </p>
    </li>
  );
}

/**
 * Participantes em **quadrados 1:1** (itens 77 a 80), centralizados, com o nome e `mudo` sobre o
 * quadro; quem fala ganha borda `fg`. Com `featuredId` (a tela compartilhada) o palco enche o espaço
 * e os outros viram uma faixa de quadrados fixos embaixo.
 */
export function ParticipantGrid({ participants, featuredId, tileSize }: ParticipantGridProps) {
  const { featured, rest } = splitFeatured(participants, featuredId);
  if (featured) {
    return (
      <ul
        aria-label="participantes"
        data-layout="stage"
        className="m-0 flex h-full min-h-0 list-none flex-col gap-3 p-0"
      >
        <li className="m-0 min-h-0 flex-1 list-none p-0">
          <ul className="m-0 h-full list-none p-0">
            <Tile item={featured} featured />
          </ul>
        </li>
        <li data-strip="true" className="m-0 shrink-0 list-none p-0">
          <ul className="m-0 flex list-none justify-center gap-3 overflow-x-auto p-0">
            {rest.map((item) => (
              <Tile key={item.id} item={item} side={STRIP_SIDE} />
            ))}
          </ul>
        </li>
      </ul>
    );
  }
  return (
    <ul
      aria-label="participantes"
      className="m-0 flex h-full min-h-0 list-none flex-wrap content-center items-center justify-center gap-3 p-0"
    >
      {rest.map((item) => (
        <Tile key={item.id} item={item} side={tileSize} />
      ))}
    </ul>
  );
}

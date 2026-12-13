import type { ReactNode } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { cx } from '../lib/cx';
import { gridColumns, splitFeatured } from './call-format';

export interface ParticipantItem {
  id: string;
  name: string;
  /** Sou eu: o nome ganha `você`. */
  self: boolean;
  /** O estado já em texto (`microfone ligado · câmera desligada · falando`). */
  statusText: string;
  speaking: boolean;
  /** A mídia dele não decifra: o quadro mostra o texto e **nunca** a imagem. */
  keyless: boolean;
  /** O vídeo ou a tela (um `<video>` do app). Sem ele, o quadro mostra o avatar. */
  media?: ReactNode | undefined;
}

export interface ParticipantGridProps {
  participants: ParticipantItem[];
  /** Quem está compartilhando a tela: o quadro dele fica em destaque. */
  featuredId?: string | undefined;
}

const COLUMNS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' } as const;

function Tile({ item, featured }: { item: ParticipantItem; featured: boolean }) {
  return (
    <li
      data-featured={featured ? 'true' : undefined}
      className={cx(
        'm-0 flex list-none flex-col gap-2 border p-3',
        item.speaking ? 'border-fg' : 'border-border',
        featured && 'min-h-48',
      )}
    >
      <div className="flex min-h-24 flex-1 items-center justify-center">
        {item.media && !item.keyless ? (
          item.media
        ) : (
          <AsciiAvatar seed={item.id} size="lg" active={item.speaking} />
        )}
      </div>
      <p className="m-0 text-sm text-fg">
        {item.name}
        {item.self ? <span className="text-muted"> · você</span> : null}
      </p>
      <p className="m-0 text-xs text-muted">{item.statusText}</p>
    </li>
  );
}

/**
 * Grade de participantes: nome, estados em texto e borda `fg` em quem fala. 1 pessoa em uma coluna,
 * 2 a 4 em duas, 5 ou mais em três; a tela compartilhada sobe para um destaque acima da grade.
 */
export function ParticipantGrid({ participants, featuredId }: ParticipantGridProps) {
  const { featured, rest } = splitFeatured(participants, featuredId);
  return (
    <ul aria-label="participantes" className="m-0 flex list-none flex-col gap-3 p-0">
      {featured ? <Tile item={featured} featured /> : null}
      <li className="m-0 list-none p-0">
        <ul className={cx('m-0 grid list-none gap-3 p-0', COLUMNS[gridColumns(rest.length)])}>
          {rest.map((item) => (
            <Tile key={item.id} item={item} featured={false} />
          ))}
        </ul>
      </li>
    </ul>
  );
}

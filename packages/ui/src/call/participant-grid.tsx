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
  /**
   * Modo palco (a tela de chamada): a grade enche a altura do espaço; o destaque ocupa o que sobra e
   * os outros ficam numa faixa rolável embaixo. Sem isso, os quadros têm altura própria.
   */
  fill?: boolean | undefined;
}

const COLUMNS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' } as const;

function Tile({
  item,
  featured,
  fill,
  strip = false,
}: {
  item: ParticipantItem;
  featured: boolean;
  fill: boolean;
  strip?: boolean;
}) {
  return (
    <li
      data-featured={featured ? 'true' : undefined}
      className={cx(
        'm-0 flex list-none flex-col gap-2 border p-3',
        item.speaking ? 'border-fg' : 'border-border',
        featured && !fill && 'min-h-48',
        fill && 'h-full min-h-0',
        strip && 'w-56 shrink-0',
      )}
    >
      <div
        className={cx(
          'flex items-center justify-center',
          fill ? 'min-h-0 flex-1' : 'min-h-24 flex-1',
        )}
      >
        {item.media && !item.keyless ? (
          item.media
        ) : (
          <AsciiAvatar seed={item.id} size="lg" active={item.speaking} />
        )}
      </div>
      <p className="m-0 truncate text-sm text-fg">
        {item.name}
        {item.self ? <span className="text-muted"> · você</span> : null}
      </p>
      <p className="m-0 truncate text-xs text-muted">{item.statusText}</p>
    </li>
  );
}

/**
 * Grade de participantes: nome, estados em texto e borda `fg` em quem fala. 1 pessoa em uma coluna,
 * 2 a 4 em duas, 5 ou mais em três; a tela compartilhada sobe para um destaque acima da grade. Com
 * `fill` (a tela de chamada) a grade enche o espaço e o destaque vira o palco, com os outros numa
 * faixa embaixo.
 */
export function ParticipantGrid({ participants, featuredId, fill = false }: ParticipantGridProps) {
  const { featured, rest } = splitFeatured(participants, featuredId);
  const columns = gridColumns(rest.length);
  if (fill) {
    return (
      <ul
        aria-label="participantes"
        data-layout="stage"
        className="m-0 flex h-full min-h-0 list-none flex-col gap-3 p-0"
      >
        {featured ? (
          <li className="m-0 min-h-0 flex-1 list-none p-0">
            <ul className="m-0 h-full list-none p-0">
              <Tile item={featured} featured fill />
            </ul>
          </li>
        ) : null}
        <li
          data-strip={featured ? 'true' : undefined}
          className={cx('m-0 list-none p-0', featured ? 'h-40 shrink-0' : 'min-h-0 flex-1')}
        >
          <ul
            className={cx(
              'm-0 h-full list-none p-0',
              featured
                ? 'flex gap-3 overflow-x-auto'
                : cx('grid auto-rows-fr gap-3', COLUMNS[columns]),
            )}
          >
            {rest.map((item) => (
              <Tile key={item.id} item={item} featured={false} fill strip={featured !== null} />
            ))}
          </ul>
        </li>
      </ul>
    );
  }
  return (
    <ul aria-label="participantes" className="m-0 flex list-none flex-col gap-3 p-0">
      {featured ? <Tile item={featured} featured fill={false} /> : null}
      <li className="m-0 list-none p-0">
        <ul className={cx('m-0 grid list-none gap-3 p-0', COLUMNS[columns])}>
          {rest.map((item) => (
            <Tile key={item.id} item={item} featured={false} fill={false} />
          ))}
        </ul>
      </li>
    </ul>
  );
}

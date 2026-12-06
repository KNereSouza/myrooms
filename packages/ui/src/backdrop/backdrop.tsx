import {
  BACKDROP_COLS,
  type BackdropVariant,
  backdropMotion,
  type CipherField,
  cipherField,
  dotRows,
  type FieldSpark,
  gridRows,
  patternSparks,
} from '@myrooms/design-tokens';
import { type CSSProperties, type HTMLAttributes, type ReactNode, useMemo } from 'react';
import { CipherRain } from '../cipher-rain/cipher-rain';
import { cx } from '../lib/cx';

export interface BackdropProps extends HTMLAttributes<HTMLDivElement> {
  variant: BackdropVariant;
  /**
   * `fixed`: cobre a janela e fica atrás de tudo (fundo de página).
   * `absolute` (padrão): cobre o contêiner pai, que precisa ser `relative`.
   */
  position?: 'absolute' | 'fixed' | undefined;
  /** Semente dos padrões aleatórios (`field`, `rain`). */
  seed?: number | undefined;
}

const PRE = 'm-0 whitespace-pre font-mono text-xs leading-tight text-border';

interface SparkSpot {
  row: number;
  col: number;
  delayMs: number;
  /** Letra que aparece por cima do caractere durante o brilho. */
  glyph?: string | null | undefined;
}

/** Linhas de texto em que alguns caracteres acendem (e, às vezes, viram uma letra). */
function SparkLines({ lines, sparks }: { lines: string[]; sparks: SparkSpot[] }) {
  const bySpot = new Map(sparks.map((s) => [`${s.row}:${s.col}`, s]));
  return lines.map((line, r) => {
    const parts: ReactNode[] = [];
    let start = 0;
    [...line].forEach((ch, c) => {
      const spark = bySpot.get(`${r}:${c}`);
      if (!spark) {
        return;
      }
      parts.push(line.slice(start, c));
      const style = {
        '--mr-spark-ms': `${backdropMotion.sparkMs}ms`,
        '--mr-spark-delay': `${spark.delayMs}ms`,
      } as CSSProperties;
      parts.push(
        <span
          key={`${spark.row}:${spark.col}`}
          className={cx('mr-spark', spark.glyph && 'mr-glyph')}
          data-glyph={spark.glyph ?? undefined}
          style={style}
        >
          {ch}
        </span>,
      );
      start = c + 1;
    });
    parts.push(line.slice(start));
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: linhas fixas do padrão
      <span key={r} className="block">
        {parts}
      </span>
    );
  });
}

/** Padrão centralizado e cortado nas bordas (pontos, grade), com brilhos esparsos. */
function Pattern({ rows, seed }: { rows: string[]; seed: number }) {
  const sparks = useMemo(() => patternSparks(rows, seed), [rows, seed]);
  return (
    <pre
      className={cx(PRE, 'absolute top-0 left-1/2 -translate-x-1/2')}
      style={{ width: `${BACKDROP_COLS}ch` }}
    >
      <SparkLines lines={rows} sparks={sparks} />
    </pre>
  );
}

/** Uma faixa do campo de ciphertext, com os caracteres que acendem. */
function FieldBand({
  lines,
  sparks,
  side,
}: {
  lines: string[];
  sparks: FieldSpark[];
  side: 'left' | 'right';
}) {
  return (
    <pre className={cx(PRE, 'absolute top-0', side === 'left' ? 'left-0' : 'right-0')}>
      <SparkLines lines={lines} sparks={sparks.filter((s) => s.side === side)} />
    </pre>
  );
}

function Field({ field }: { field: CipherField }) {
  return (
    <>
      <FieldBand lines={field.left} sparks={field.sparks} side="left" />
      <FieldBand lines={field.right} sparks={field.sparks} side="right" />
    </>
  );
}

/** Pontos + uma linha que varre a tela devagar, de cima para baixo. */
function Scan({ rows, seed }: { rows: string[]; seed: number }) {
  const style = { '--mr-scan-ms': `${backdropMotion.scanMs}ms` } as CSSProperties;
  return (
    <>
      <Pattern rows={rows} seed={seed} />
      <div
        className={cx(PRE, 'mr-scanline absolute inset-x-0 top-0 overflow-hidden text-muted')}
        style={style}
      >
        {'-'.repeat(BACKDROP_COLS)}
      </div>
    </>
  );
}

/**
 * Fundo decorativo da marca, em ASCII monocromático: `dots`, `grid`, `field`, `scan`, `rain` ou
 * `none` (preto total, o único estático). Fica atrás do conteúdo e não recebe eventos. Animações
 * respeitam reduced-motion.
 * Quando usar cada uma: `backdropUsage` (design-tokens) e `design-system.md`.
 */
export function Backdrop({
  variant,
  position = 'absolute',
  seed = 11,
  className,
  ...rest
}: BackdropProps) {
  const field = useMemo(() => (variant === 'field' ? cipherField(seed) : null), [variant, seed]);
  const dots = useMemo(() => dotRows(), []);
  const grid = useMemo(() => gridRows(), []);
  if (variant === 'none') {
    return null;
  }
  return (
    <div
      aria-hidden="true"
      className={cx(
        'pointer-events-none inset-0 select-none overflow-hidden',
        position === 'fixed' ? 'fixed -z-10' : 'absolute',
        className,
      )}
      {...rest}
    >
      {variant === 'dots' ? <Pattern rows={dots} seed={seed} /> : null}
      {variant === 'grid' ? <Pattern rows={grid} seed={seed} /> : null}
      {field ? <Field field={field} /> : null}
      {variant === 'scan' ? <Scan rows={dots} seed={seed} /> : null}
      {variant === 'rain' ? <CipherRain seed={seed} /> : null}
    </div>
  );
}

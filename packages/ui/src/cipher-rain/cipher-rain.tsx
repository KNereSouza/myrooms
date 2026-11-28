import { cipherRain } from '@myrooms/design-tokens';
import { type CSSProperties, type HTMLAttributes, useMemo } from 'react';
import { cx } from '../lib/cx';

export interface CipherRainProps extends HTMLAttributes<HTMLDivElement> {
  /** Número de colunas (metade em cada lateral). Padrão: 16. */
  columns?: number | undefined;
  /** Semente: a mesma semente gera a mesma chuva. */
  seed?: number | undefined;
}

/**
 * Fundo decorativo: chuva lenta de ciphertext (base64) nas laterais, em `border`. É o que o
 * servidor enxerga das mensagens (E2EE). O centro fica limpo para o conteúdo. Some com
 * reduced-motion. Posicione dentro de um contêiner `relative`.
 */
export function CipherRain({ columns = 16, seed = 7, className, ...rest }: CipherRainProps) {
  const cols = useMemo(() => cipherRain(columns, seed), [columns, seed]);
  return (
    <div
      aria-hidden="true"
      className={cx(
        'mr-rain pointer-events-none absolute inset-0 overflow-hidden font-mono text-xs',
        className,
      )}
      {...rest}
    >
      {cols.map((col) => {
        const style = {
          left: `${(col.x * 100).toFixed(2)}%`,
          '--mr-rain-ms': `${col.durationMs}ms`,
          '--mr-rain-delay': `${-Math.round(col.offset * col.durationMs)}ms`,
        } as CSSProperties;
        return (
          <span key={`${col.x}-${col.chars}`} className="mr-rain-col" style={style}>
            {col.chars.slice(0, -1)}
            <span className="text-muted">{col.chars.slice(-1)}</span>
          </span>
        );
      })}
    </div>
  );
}

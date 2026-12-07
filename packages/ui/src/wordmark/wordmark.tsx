import {
  brand,
  randomCipherChar,
  sweepDelay,
  wordmarkAscii,
  wordmarkMotion,
} from '@myrooms/design-tokens';
import { type CSSProperties, type HTMLAttributes, useEffect, useState } from 'react';
import { cx } from '../lib/cx';

export type WordmarkMode = 'reveal' | 'loop' | 'static';
export type WordmarkSize = 'xs' | 'sm' | 'md' | 'lg';

export interface WordmarkProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * `reveal`: o logo começa como ciphertext embaralhado e é "descriptografado" da esquerda
   * para a direita; depois o feixe passa em loop (intro).
   * `loop`: logo visível com o feixe passando de tempos em tempos.
   * `static`: sem animação.
   */
  mode?: WordmarkMode | undefined;
  size?: WordmarkSize | undefined;
  /** Mostra `by kneresz` abaixo. Padrão: `true`. */
  byline?: boolean | undefined;
}

const SIZE: Record<WordmarkSize, string> = {
  xs: 'text-[0.4rem]',
  sm: 'text-2xs',
  md: 'text-2xs sm:text-xs md:text-sm',
  lg: 'text-xs sm:text-sm md:text-lg lg:text-xl',
};

const COLS = wordmarkAscii[0]?.length ?? 0;

/** Variáveis CSS lidas por `wordmark.css`. Custom properties não existem no tipo do React. */
function vars(values: Record<string, string>): CSSProperties {
  return values as CSSProperties;
}

const ROOT_VARS = vars({
  '--mr-wm-sweep': `${wordmarkMotion.decryptMs}ms`,
  '--mr-wm-cycle': `${wordmarkMotion.cycleMs}ms`,
});

const CHAR_VARS = Array.from({ length: COLS }, (_, col) =>
  vars({ '--mr-wm-delay': `${sweepDelay(col, COLS)}ms` }),
);

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Fração (0..1) já descriptografada; `null` quando a descriptografia acabou. */
function useDecryptProgress(active: boolean): number | null {
  const [progress, setProgress] = useState<number | null>(active ? 0 : null);
  useEffect(() => {
    if (!active || prefersReducedMotion()) {
      setProgress(null);
      return;
    }
    const start = performance.now();
    const timer = setInterval(() => {
      const p = (performance.now() - start) / wordmarkMotion.decryptMs;
      setProgress(p >= 1 ? null : p);
      if (p >= 1) {
        clearInterval(timer);
      }
    }, wordmarkMotion.scrambleTickMs);
    return () => clearInterval(timer);
  }, [active]);
  return progress;
}

/** Classe de cor de um caractere durante a descriptografia. */
function decryptTone(x: number, progress: number): string {
  if (x > progress) {
    return 'text-border';
  }
  return progress - x < wordmarkMotion.decryptBand ? 'text-fg' : 'text-muted';
}

/** `data-mode` do CSS: estático, descriptografando (JS) ou feixe em loop. */
function wordmarkCssMode(mode: WordmarkMode, decrypting: boolean): 'static' | 'decrypt' | 'loop' {
  if (mode === 'static') {
    return 'static';
  }
  return decrypting ? 'decrypt' : 'loop';
}

/**
 * Wordmark `my` / `rooms` em ASCII. Na intro é "descriptografado" (ciphertext → logo) e depois
 * um feixe corre da esquerda para a direita, acendendo os caracteres de `muted` para `fg`.
 * Sem glow, sem cor nova; respeita reduced-motion.
 */
export function Wordmark({
  mode = 'loop',
  size = 'lg',
  byline = true,
  className,
  ...rest
}: WordmarkProps) {
  const progress = useDecryptProgress(mode === 'reveal');
  const decrypting = progress !== null;
  const cssMode = wordmarkCssMode(mode, decrypting);

  return (
    <div
      className={cx('inline-flex flex-col items-center gap-4', className)}
      style={ROOT_VARS}
      {...rest}
    >
      <pre
        role="img"
        aria-label={brand.name}
        data-mode={cssMode}
        className={cx(
          'mr-wordmark m-0 font-mono font-bold leading-tight',
          SIZE[size],
          mode === 'static' ? 'text-fg' : 'text-muted',
        )}
      >
        {wordmarkAscii.map((row, r) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: linhas fixas da arte ASCII
          <span key={r} className="block">
            {[...row].map((ch, c) => {
              if (decrypting && ch !== ' ') {
                const x = COLS <= 1 ? 0 : c / (COLS - 1);
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: colunas fixas da arte ASCII
                  <span key={c} className={decryptTone(x, progress)}>
                    {x > progress ? randomCipherChar() : ch}
                  </span>
                );
              }
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: colunas fixas da arte ASCII
                <span key={c} className="mr-wordmark-char" style={CHAR_VARS[c]}>
                  {ch}
                </span>
              );
            })}
          </span>
        ))}
      </pre>
      {byline ? (
        <p
          data-mode={mode === 'reveal' ? 'reveal' : 'loop'}
          className="mr-wordmark-byline text-xs lowercase text-muted"
        >
          {brand.byline}
        </p>
      ) : null}
    </div>
  );
}

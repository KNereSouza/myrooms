import { wordmarkAscii, wordmarkMotion } from '@myrooms/design-tokens';

/**
 * Modelo do feixe para o Animated do RN, equivalente ao CSS do `@myrooms/ui`.
 * Posição `p` em "larguras do wordmark": a coluna em `x` (0..1) fica `fg` em `p = x + lead`
 * e volta a `muted` em `p = x + lead + tail`.
 */
const { sweepMs, cycleMs, leadRatio, tailRatio } = wordmarkMotion;

export const SWEEP_LEAD = (leadRatio * cycleMs) / sweepMs;
export const SWEEP_TAIL = (tailRatio * cycleMs) / sweepMs;
/** Até onde a posição precisa ir para a última coluna terminar o rastro. */
export const SWEEP_END = 1 + SWEEP_LEAD + SWEEP_TAIL;
export const SWEEP_TRAVEL_MS = Math.round(sweepMs * SWEEP_END);
export const SWEEP_PAUSE_MS = Math.max(0, cycleMs - SWEEP_TRAVEL_MS);

export const WORDMARK_COLS = wordmarkAscii[0]?.length ?? 0;

/** Colunas verticais da arte (cada uma vira um Text animado). */
export const wordmarkColumns: readonly string[] = Array.from({ length: WORDMARK_COLS }, (_, c) =>
  wordmarkAscii.map((row) => row[c] ?? ' ').join('\n'),
);

/** Posição horizontal (0..1) da coluna no wordmark. */
export function columnX(col: number): number {
  return WORDMARK_COLS <= 1 ? 0 : col / (WORDMARK_COLS - 1);
}

/** Largura aproximada de um caractere da Space Mono, em `em`. */
export const MONO_ADVANCE = 0.62;

/** Maior fonte em que o wordmark cabe em `available` px, limitada a `max`. */
export function fitFontSize(available: number, max: number, min = 6): number {
  const size = Math.floor((available / (WORDMARK_COLS * MONO_ADVANCE)) * 2) / 2;
  return Math.max(min, Math.min(max, size));
}

/**
 * Fundos da marca (`Backdrop`): padrões em ASCII, monocromáticos (`border`, com destaques em
 * `muted`), sem gradiente nem cor nova. Puro TS: a web (`@myrooms/ui`) e o mobile
 * (`@myrooms/ui-native`) desenham a partir das mesmas linhas.
 */
import { randomCipherChar, seededRandom } from './brand';

export const BACKDROP_VARIANTS = ['none', 'dots', 'grid', 'field', 'scan', 'rain'] as const;
export type BackdropVariant = (typeof BACKDROP_VARIANTS)[number];

/** Para que serve cada variante. Documentação viva (Storybook e regra do design system). */
export const backdropUsage: Record<BackdropVariant, string> = {
  none: 'Fundo sólido. Telas densas de dados.',
  dots: 'Pontos espaçados, estático. Padrão das telas de trabalho (painéis, listas).',
  grid: 'Grade de cruzes, estática, ar de prancheta. Configurações e telas vazias.',
  field: 'Ciphertext estático nas bordas, com alguns caracteres acendendo. Salas e chat.',
  scan: 'Pontos + uma linha de varredura lenta. Esperas: conectando, chamando.',
  rain: 'Chuva de ciphertext nas laterais. Só telas de entrada e acesso (intro, login).',
};

/** Variantes animadas (desligam a animação com reduced-motion). */
export const ANIMATED_BACKDROPS: ReadonlySet<BackdropVariant> = new Set(['field', 'scan', 'rain']);

/** Tamanho do padrão em caracteres. Grande o bastante para cobrir telas largas; o resto é cortado. */
export const BACKDROP_COLS = 240;
export const BACKDROP_ROWS = 90;

/** Linhas de pontos: um `·` a cada `step` colunas, linhas alternadas deslocadas (quincôncio). */
export function dotRows(cols = BACKDROP_COLS, rows = BACKDROP_ROWS, step = 6): string[] {
  return Array.from({ length: rows }, (_, r) => {
    if (r % 2 === 1) {
      return '';
    }
    const offset = (r / 2) % 2 === 0 ? 0 : step / 2;
    return Array.from({ length: cols }, (_cell, c) => ((c - offset) % step === 0 ? '·' : ' ')).join(
      '',
    );
  });
}

/** Grade de cruzes `+` a cada `step` colunas e `rowStep` linhas. */
export function gridRows(
  cols = BACKDROP_COLS,
  rows = BACKDROP_ROWS,
  step = 12,
  rowStep = 4,
): string[] {
  return Array.from({ length: rows }, (_, r) =>
    r % rowStep === 0
      ? Array.from({ length: cols }, (_cell, c) => (c % step === 0 ? '+' : ' ')).join('')
      : '',
  );
}

export interface FieldSpark {
  side: 'left' | 'right';
  row: number;
  col: number;
  /** Atraso (ms) do brilho deste caractere, para não piscarem juntos. */
  delayMs: number;
}

export interface CipherField {
  /** Faixa colada na borda esquerda e na direita; o centro da tela fica livre. */
  left: string[];
  right: string[];
  /** Poucos caracteres que acendem de vez em quando (`muted`). */
  sparks: FieldSpark[];
}

function band(random: () => number, cols: number, rows: number, fill: number): string[] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, (_, c) => {
      // Mais denso junto à borda, rareando em direção ao centro.
      const edge = 1 - c / cols;
      return random() < fill * (0.35 + 0.65 * edge) ? randomCipherChar(random) : ' ';
    }).join(''),
  );
}

/**
 * Campo de ciphertext em duas faixas laterais de `bandCols` colunas (a direita espelhada, mais
 * densa junto à borda). Determinístico pela semente.
 */
export function cipherField(
  seed = 11,
  bandCols = 28,
  rows: number = BACKDROP_ROWS,
  sparkCount = 18,
): CipherField {
  const random = seededRandom(seed);
  const left = band(random, bandCols, rows, 0.75);
  const right = band(random, bandCols, rows, 0.75).map((r) => [...r].reverse().join(''));
  const sparks: FieldSpark[] = [];
  let guard = 0;
  while (sparks.length < sparkCount && guard++ < sparkCount * 50) {
    const side = random() < 0.5 ? 'left' : 'right';
    const lines = side === 'left' ? left : right;
    const row = Math.floor(random() * rows);
    const col = Math.floor(random() * bandCols);
    const ch = lines[row]?.[col];
    if (ch && ch !== ' ') {
      sparks.push({ side, row, col, delayMs: Math.round(random() * 9000) });
    }
  }
  return { left, right, sparks };
}

/** Tempos das variantes animadas (ms). */
export const backdropMotion = {
  sparkMs: 9000,
  scanMs: 14_000,
} as const;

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
  none: 'Preto total, sem animação. Telas densas de dados.',
  dots: 'Pontos espaçados; alguns acendem e, de vez em quando, um vira letra. Padrão das telas de trabalho (painéis, listas).',
  grid: 'Grade de cruzes, com alguns pontos que acendem. Ar de prancheta: configurações e telas vazias.',
  field: 'Ciphertext estático nas bordas, com alguns caracteres acendendo. Salas e chat.',
  scan: 'Pontos + uma linha de varredura lenta. Esperas: conectando, chamando.',
  rain: 'Chuva de ciphertext nas laterais. Só telas de entrada e acesso (intro, login).',
};

/** Variantes animadas (desligam a animação com reduced-motion). Só `none` é estática. */
export const ANIMATED_BACKDROPS: ReadonlySet<BackdropVariant> = new Set([
  'dots',
  'grid',
  'field',
  'scan',
  'rain',
]);

/** Tamanho do padrão em caracteres. Grande o bastante para cobrir telas largas; o resto é cortado. */
export const BACKDROP_COLS = 240;
export const BACKDROP_ROWS = 90;

/** Passo (em células) do tamanho do padrão: um redimensionar não o refaz a cada pixel. */
const GRID_STEP = 8;

export interface BackdropGridInput {
  /** Tamanho da área a cobrir, na unidade da plataforma (px no web, pt no nativo). */
  width: number;
  height: number;
  /** Largura de um caractere e altura de uma linha, na mesma unidade. */
  charWidth: number;
  lineHeight: number;
}

/**
 * Quantas colunas e linhas o padrão precisa para cobrir a área inteira. Arredonda para cima em
 * múltiplos de 8. Medida inválida (0, negativa, NaN) volta ao tamanho padrão.
 */
export function backdropGridSize(input: BackdropGridInput): { cols: number; rows: number } {
  const values = [input.width, input.height, input.charWidth, input.lineHeight];
  if (!values.every((v) => Number.isFinite(v) && v > 0)) {
    return { cols: BACKDROP_COLS, rows: BACKDROP_ROWS };
  }
  const roundUp = (n: number) => Math.ceil(n / GRID_STEP) * GRID_STEP;
  return {
    cols: roundUp(input.width / input.charWidth),
    rows: roundUp(input.height / input.lineHeight),
  };
}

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

export interface PatternSpark {
  row: number;
  col: number;
  /** Atraso (ms) do brilho, para não acenderem juntos. */
  delayMs: number;
  /** Letra que aparece no lugar do ponto durante o brilho (`null`: só acende). */
  glyph: string | null;
}

/**
 * Sorteia `count` células de um padrão (pontos, grade) que acendem de vez em quando. Cerca de
 * `glyphShare` delas viram uma letra de ciphertext durante o brilho. Determinístico pela semente.
 */
export function patternSparks(
  rows: readonly string[],
  seed = 11,
  count = 36,
  glyphShare = 0.3,
): PatternSpark[] {
  const cells: Array<{ row: number; col: number }> = [];
  rows.forEach((line, row) => {
    [...line].forEach((ch, col) => {
      if (ch !== ' ') {
        cells.push({ row, col });
      }
    });
  });
  const random = seededRandom(seed);
  const sparks: PatternSpark[] = [];
  for (let i = 0; i < count && cells.length > 0; i++) {
    const [cell] = cells.splice(Math.floor(random() * cells.length), 1);
    if (cell) {
      sparks.push({
        ...cell,
        delayMs: Math.round(random() * backdropMotion.sparkMs),
        glyph: random() < glyphShare ? randomCipherChar(random) : null,
      });
    }
  }
  return sparks;
}

/** Tempos das variantes animadas (ms). */
export const backdropMotion = {
  sparkMs: 9000,
  scanMs: 14_000,
} as const;

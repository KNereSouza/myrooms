/**
 * Identidade do myrooms: wordmark ASCII e o feixe de luz que o percorre.
 *
 * Puro TS (sem DOM/RN): a mesma arte e os mesmos tempos alimentam `@myrooms/ui` (CSS) e
 * `@myrooms/ui-native` (Animated). O feixe é uma transição de cor caractere a caractere,
 * `muted` → `fg` → `muted`, da esquerda para a direita. Sem glow, sem cor nova.
 */

export const brand = {
  name: 'myrooms',
  byline: 'by kneresz',
} as const;

/** Glifos no estilo figlet "standard", 5 linhas. Só as letras usadas pela marca. */
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  m: [' _ __ ___  ', "| '_ ` _ \\ ", '| | | | | |', '|_| |_| |_|', '           '],
  y: [' _   _ ', '| | | |', '| |_| |', ' \\__, |', ' |___/ '],
  r: [' _ __ ', "| '__|", '| |   ', '|_|   ', '      '],
  o: ['  ___  ', ' / _ \\ ', '| (_) |', ' \\___/ ', '       '],
  s: [' ___ ', '/ __|', '\\__ \\', '|___/', '     '],
};

export const ASCII_ROWS = 5;

/** Renderiza `text` com os glifos da marca. Todas as linhas têm o mesmo comprimento. */
export function renderAscii(text: string): string[] {
  const rows = Array.from({ length: ASCII_ROWS }, () => '');
  for (const ch of text) {
    const glyph = GLYPHS[ch];
    if (!glyph) {
      throw new Error(`glifo ASCII ausente para "${ch}"`);
    }
    glyph.forEach((line, i) => {
      rows[i] += line;
    });
  }
  return rows;
}

/** Recuo da segunda linha ("rooms") em relação a "my". */
export const WORDMARK_INDENT = 4;

/**
 * Wordmark em duas linhas: "my" e, recuado, "rooms" (9 linhas × 40 colunas).
 * Todas as linhas têm o mesmo comprimento.
 */
export const wordmarkAscii: readonly string[] = (() => {
  const rows = [
    ...renderAscii('my'),
    ...renderAscii('rooms').map((r) => ' '.repeat(WORDMARK_INDENT) + r),
  ];
  while (rows.length > 0 && rows.at(-1)?.trim() === '') {
    rows.pop();
  }
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.padEnd(width));
})();

/** Alfabeto do "ciphertext" (base64) usado na descriptografia do logo e na chuva de fundo. */
export const CIPHER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

/** Um caractere base64 aleatório (visual do "ciphertext"; não é para criptografia). */
export function randomCipherChar(random: () => number = Math.random): string {
  return CIPHER_CHARS[Math.floor(random() * CIPHER_CHARS.length)] ?? '=';
}

/**
 * Tempos do feixe (ms). `sweepMs`: o feixe atravessa o wordmark de ponta a ponta.
 * `cycleMs`: período completo (travessia + rastro + pausa) do loop.
 * `leadRatio`/`tailRatio`: frações do ciclo em que cada caractere sobe para `fg` e volta a `muted`.
 */
export const wordmarkMotion = {
  sweepMs: 1400,
  cycleMs: 5600,
  leadRatio: 0.03,
  tailRatio: 0.12,
  /** Descriptografia da intro: a frente que "assenta" os caracteres vai da esquerda à direita. */
  decryptMs: 1400,
  /** Troca dos caracteres ainda embaralhados (ms). */
  scrambleTickMs: 60,
  /** Largura do brilho atrás da frente de descriptografia, em fração do wordmark. */
  decryptBand: 0.12,
  /** Duração da intro (entrada): descriptografia + respiro antes de seguir para o login. */
  introMs: 2600,
} as const;

/** Atraso (ms) do feixe na coluna `col` de um wordmark com `cols` colunas. */
export function sweepDelay(col: number, cols: number): number {
  if (cols <= 1) {
    return 0;
  }
  return Math.round((col / (cols - 1)) * wordmarkMotion.sweepMs);
}

/** Tempos da chuva de ciphertext do fundo (ms por queda completa). */
export const rainMotion = {
  minMs: 14_000,
  maxMs: 26_000,
  /** Comprimento de cada coluna, em caracteres. */
  length: 24,
  /** A chuva só cai nas faixas laterais: o centro (logo e formulário) fica limpo. */
  sideBand: 0.24,
} as const;

export interface RainColumn {
  /** Posição horizontal (0..1), sempre dentro das faixas laterais. */
  x: number;
  /** Caracteres de cima para baixo; o último é a "cabeça" (mais clara). */
  chars: string;
  durationMs: number;
  /** Fase inicial (0..1) para as colunas não começarem todas juntas. */
  offset: number;
}

/** Gerador pseudoaleatório determinístico (LCG), para a chuva ser estável entre renders. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/**
 * Colunas da chuva de ciphertext: metade em cada faixa lateral.
 * `sideBand` (0..0.5) é a largura de cada faixa; em telas estreitas use a margem lateral.
 */
export function cipherRain(
  count: number,
  seed = 7,
  sideBand: number = rainMotion.sideBand,
): RainColumn[] {
  const random = seededRandom(seed);
  const { minMs, maxMs, length } = rainMotion;
  return Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const slot = Math.floor(i / 2) / Math.max(1, Math.ceil(count / 2));
    const x = left ? slot * sideBand : 1 - sideBand + slot * sideBand;
    return {
      x: Math.min(0.98, x + random() * (sideBand / Math.ceil(count / 2)) * 0.8),
      chars: Array.from({ length }, () => randomCipherChar(random)).join(''),
      durationMs: Math.round(minMs + random() * (maxMs - minMs)),
      offset: random(),
    };
  });
}

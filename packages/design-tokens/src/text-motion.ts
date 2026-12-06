/**
 * Movimento de texto da marca, em funções puras: o `carregando...` que cifra de tempos em tempos e o
 * texto "digitado" de erros e confirmações. A web (`@myrooms/ui`) e o mobile (`@myrooms/ui-native`)
 * só avançam o relógio e desenham o resultado.
 */
import { randomCipherChar, seededRandom } from './brand';

/** Texto padrão do estado de carregamento (sem os pontos, que animam). */
export const LOADING_LABEL = 'carregando';

export const loadingMotion = {
  /** Um passo do relógio (ms). */
  tickMs: 120,
  /** Os pontos avançam (`.`, `..`, `...`) a cada tantos passos. */
  dotsEveryTicks: 4,
  /** O texto cifra e decifra a cada tantos passos (~5 s). */
  cipherEveryTicks: 40,
  /** Duração da cifra (em passos): sobe até cifrar tudo e volta. */
  cipherTicks: 9,
} as const;

export interface LoadingFrame {
  /** O rótulo, possivelmente em meio à cifra. */
  text: string;
  /** `.`, `..` ou `...`: quem desenha deve reservar a largura de três pontos. */
  dots: string;
}

/** Quadro do carregamento no passo `tick`. Determinístico: o mesmo passo gera o mesmo quadro. */
export function loadingFrame(label: string, tick: number): LoadingFrame {
  const { dotsEveryTicks, cipherEveryTicks, cipherTicks } = loadingMotion;
  const dots = '.'.repeat((Math.floor(tick / dotsEveryTicks) % 3) + 1);
  const phase = tick % cipherEveryTicks;
  if (phase >= cipherTicks) {
    return { text: label, dots };
  }
  // 0 no começo, 1 no meio (tudo cifrado), 0 no fim: cifra e volta a decifrar.
  const scrambled = 1 - Math.abs((2 * phase) / (cipherTicks - 1) - 1);
  const random = seededRandom(tick * 7919 + 13);
  const text = [...label]
    .map((ch) => (ch === ' ' || random() >= scrambled ? ch : randomCipherChar(random)))
    .join('');
  return { text, dots };
}

export const typewriterMotion = {
  /** Rápido o bastante para não atrasar a leitura de uma mensagem curta. */
  msPerChar: 20,
} as const;

/** Parte de `text` já "digitada" depois de `elapsedMs`. */
export function typedText(
  text: string,
  elapsedMs: number,
  msPerChar: number = typewriterMotion.msPerChar,
): string {
  const chars = [...text];
  const count = Math.min(chars.length, Math.max(0, Math.floor(elapsedMs / msPerChar)));
  return chars.slice(0, count).join('');
}

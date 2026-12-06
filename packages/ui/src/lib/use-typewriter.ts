import { typedText, typewriterMotion } from '@myrooms/design-tokens';
import { useEffect, useState } from 'react';
import { useReducedMotion } from './use-reduced-motion';

/**
 * Texto "digitado" rapidamente. Recomeça quando `text` muda. Com `enabled={false}` ou com reduzir
 * movimento ligado, devolve o texto inteiro de uma vez.
 */
export function useTypewriter(text: string, enabled: boolean): string {
  const reduced = useReducedMotion();
  const [elapsed, setElapsed] = useState(0);
  const animate = enabled && !reduced;

  useEffect(() => {
    if (!animate) {
      return;
    }
    const started = performance.now();
    setElapsed(0);
    const id = setInterval(() => {
      const now = performance.now() - started;
      setElapsed(now);
      if (now >= text.length * typewriterMotion.msPerChar) {
        clearInterval(id);
      }
    }, typewriterMotion.msPerChar);
    return () => clearInterval(id);
  }, [text, animate]);

  return animate ? typedText(text, elapsed) : text;
}

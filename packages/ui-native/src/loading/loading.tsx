import { LOADING_LABEL, loadingFrame, loadingMotion } from '@myrooms/design-tokens';
import { useEffect, useState } from 'react';
import { MonoText } from '../foundations/mono-text';
import { useReducedMotion } from '../foundations/use-reduced-motion';

/**
 * Carregando: `> carregando...`. Os pontos repetem e, de tempos em tempos, o texto cifra e decifra.
 * Com reduzir movimento, fica `carregando...`. `label` vai sem os pontos (`conectando`).
 */
export function Loading({ label = LOADING_LABEL }: { label?: string | undefined }) {
  const reduced = useReducedMotion();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduced) {
      return;
    }
    const id = setInterval(() => setTick((t) => t + 1), loadingMotion.tickMs);
    return () => clearInterval(id);
  }, [reduced]);

  const frame = reduced ? { text: label, dots: '...' } : loadingFrame(label, tick);
  return (
    <MonoText tone="muted" accessibilityRole="progressbar" accessibilityLabel={`${label}...`}>
      {`> ${frame.text}`}
      {/* Reserva a largura dos três pontos para o texto não tremer. */}
      {frame.dots.padEnd(3, ' ')}
    </MonoText>
  );
}

import { describe, expect, it } from 'vitest';
import {
  CIPHER_CHARS,
  cipherRain,
  rainMotion,
  renderAscii,
  seededRandom,
  sweepDelay,
  WORDMARK_INDENT,
  wordmarkAscii,
  wordmarkMotion,
} from '../src/brand';

describe('wordmark ASCII', () => {
  it('empilha "my" e "rooms" em 9 linhas do mesmo comprimento', () => {
    expect(wordmarkAscii).toHaveLength(9);
    expect(new Set(wordmarkAscii.map((r) => r.length)).size).toBe(1);
    expect(wordmarkAscii[0]).toHaveLength(40);
    expect(wordmarkAscii.at(-1)?.trim()).not.toBe('');
    expect(wordmarkAscii[5]?.startsWith(' '.repeat(WORDMARK_INDENT))).toBe(true);
  });

  it('usa só ASCII imprimível', () => {
    for (const row of wordmarkAscii) {
      expect(row).toMatch(/^[\x20-\x7e]+$/);
    }
  });

  it('falha para letra sem glifo', () => {
    expect(() => renderAscii('x')).toThrow(/glifo/);
  });
});

describe('sweepDelay', () => {
  it('vai de 0 na primeira coluna a sweepMs na última', () => {
    expect(sweepDelay(0, 54)).toBe(0);
    expect(sweepDelay(53, 54)).toBe(wordmarkMotion.sweepMs);
    expect(sweepDelay(27, 54)).toBeGreaterThan(sweepDelay(26, 54));
  });

  it('o rastro cabe no ciclo', () => {
    const { sweepMs, cycleMs, leadRatio, tailRatio } = wordmarkMotion;
    expect(sweepMs + (leadRatio + tailRatio) * cycleMs).toBeLessThan(cycleMs);
  });
});

describe('chuva de ciphertext', () => {
  it('respeita uma faixa lateral estreita (mobile)', () => {
    for (const col of cipherRain(6, 7, 0.1)) {
      expect(col.x <= 0.1 + 0.02 || col.x >= 0.9, String(col.x)).toBe(true);
    }
  });

  it('é determinística para a mesma semente', () => {
    expect(cipherRain(8, 3)).toEqual(cipherRain(8, 3));
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });

  it('só ocupa as faixas laterais e usa o alfabeto base64', () => {
    for (const col of cipherRain(20)) {
      const inSide = col.x <= rainMotion.sideBand + 0.02 || col.x >= 1 - rainMotion.sideBand;
      expect(inSide, String(col.x)).toBe(true);
      expect(col.chars).toHaveLength(rainMotion.length);
      for (const ch of col.chars) {
        expect(CIPHER_CHARS).toContain(ch);
      }
      expect(col.durationMs).toBeGreaterThanOrEqual(rainMotion.minMs);
    }
  });
});

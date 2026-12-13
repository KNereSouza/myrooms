import { describe, expect, it } from 'vitest';
import {
  fitFontSize,
  SWEEP_LEAD,
  SWEEP_PAUSE_MS,
  SWEEP_TAIL,
  WORDMARK_COLS,
  wordmarkColumns,
} from '../../src/wordmark/wordmark-model';

describe('wordmark-model', () => {
  it('divide a arte em colunas de 5 linhas', () => {
    expect(wordmarkColumns).toHaveLength(WORDMARK_COLS);
    for (const col of wordmarkColumns) {
      expect(col.split('\n')).toHaveLength(9);
    }
  });

  it('espelha o CSS: lead 3% e tail 12% do ciclo', () => {
    expect(SWEEP_LEAD).toBeCloseTo(0.12, 2);
    expect(SWEEP_TAIL).toBeCloseTo(0.48, 2);
    expect(SWEEP_PAUSE_MS).toBeGreaterThan(0);
  });

  it('ajusta a fonte para caber na largura', () => {
    expect(fitFontSize(342, 14)).toBeLessThanOrEqual(342 / (WORDMARK_COLS * 0.62));
    expect(fitFontSize(2000, 14)).toBe(14);
    expect(fitFontSize(10, 14)).toBe(6);
  });
});

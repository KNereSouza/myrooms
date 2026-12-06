import { describe, expect, it } from 'vitest';
import {
  ANIMATED_BACKDROPS,
  BACKDROP_COLS,
  BACKDROP_VARIANTS,
  cipherField,
  dotRows,
  gridRows,
  patternSparks,
} from './backdrops';
import { CIPHER_CHARS } from './brand';

describe('backdrops', () => {
  it('pontos e grade têm a largura do padrão', () => {
    for (const row of [...dotRows(), ...gridRows()]) {
      expect(row === '' || row.length === BACKDROP_COLS).toBe(true);
    }
    expect(dotRows()[0]).toContain('·');
    expect(gridRows()[0]).toMatch(/^\+ {11}\+/);
  });

  it('campo de ciphertext: duas faixas do mesmo tamanho, determinístico', () => {
    const field = cipherField(3, 20, 30);
    expect(cipherField(3, 20, 30)).toEqual(field);
    expect(field.left).toHaveLength(30);
    for (const row of [...field.left, ...field.right]) {
      expect(row).toHaveLength(20);
      for (const ch of row.replaceAll(' ', '')) {
        expect(CIPHER_CHARS).toContain(ch);
      }
    }
  });

  it('os brilhos caem em caracteres, não em espaço', () => {
    const field = cipherField(5);
    expect(field.sparks.length).toBeGreaterThan(0);
    for (const s of field.sparks) {
      const lines = s.side === 'left' ? field.left : field.right;
      expect(lines[s.row]?.[s.col]).not.toBe(' ');
    }
  });

  it('brilhos de pontos e grade caem em células do padrão, determinísticos', () => {
    for (const rows of [dotRows(), gridRows()]) {
      const sparks = patternSparks(rows, 4, 20);
      expect(patternSparks(rows, 4, 20)).toEqual(sparks);
      expect(sparks).toHaveLength(20);
      expect(new Set(sparks.map((s) => `${s.row}:${s.col}`)).size).toBe(20);
      for (const s of sparks) {
        expect(rows[s.row]?.[s.col]).not.toBe(' ');
        expect(s.glyph === null || CIPHER_CHARS.includes(s.glyph)).toBe(true);
      }
    }
  });

  it('alguns brilhos viram letra e outros só acendem', () => {
    const sparks = patternSparks(dotRows(), 9, 80);
    expect(sparks.some((s) => s.glyph)).toBe(true);
    expect(sparks.some((s) => s.glyph === null)).toBe(true);
  });

  it('só o fundo preto (none) é estático', () => {
    const still = BACKDROP_VARIANTS.filter((v) => !ANIMATED_BACKDROPS.has(v));
    expect(still).toEqual(['none']);
  });
});

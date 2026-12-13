import { describe, expect, it } from 'vitest';
import {
  ANIMATED_BACKDROPS,
  BACKDROP_COLS,
  BACKDROP_ROWS,
  BACKDROP_VARIANTS,
  backdropGridSize,
  cipherField,
  dotRows,
  gridRows,
  patternSparks,
} from '../src/backdrops';
import { CIPHER_CHARS } from '../src/brand';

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

describe('backdropGridSize (o padrão cobre a tela inteira, seja qual for o tamanho)', () => {
  const metrics = { charWidth: 7, lineHeight: 15 };

  it('cobre a largura e a altura medidas', () => {
    const { cols, rows } = backdropGridSize({ width: 1000, height: 600, ...metrics });

    expect(cols * metrics.charWidth).toBeGreaterThanOrEqual(1000);
    expect(rows * metrics.lineHeight).toBeGreaterThanOrEqual(600);
  });

  it('janela maior que o padrão antigo (240 colunas) continua coberta', () => {
    const { cols, rows } = backdropGridSize({ width: 2560, height: 1440, ...metrics });

    expect(cols).toBeGreaterThan(BACKDROP_COLS);
    expect(rows * metrics.lineHeight).toBeGreaterThanOrEqual(1440);
  });

  it('arredonda para cima em passos fixos, para um redimensionar não refazer o padrão a cada pixel', () => {
    const a = backdropGridSize({ width: 1000, height: 600, ...metrics });
    const b = backdropGridSize({ width: 1003, height: 598, ...metrics });

    expect(b).toEqual(a);
    expect(a.cols % 8).toBe(0);
    expect(a.rows % 8).toBe(0);
  });

  it.each([
    { width: 0, height: 600, charWidth: 7, lineHeight: 15 },
    { width: 1000, height: 0, charWidth: 7, lineHeight: 15 },
    { width: 1000, height: 600, charWidth: 0, lineHeight: 15 },
    { width: 1000, height: 600, charWidth: 7, lineHeight: 0 },
    { width: Number.NaN, height: 600, charWidth: 7, lineHeight: 15 },
  ])('medida inválida (%o) cai no tamanho padrão', (input) => {
    expect(backdropGridSize(input)).toEqual({ cols: BACKDROP_COLS, rows: BACKDROP_ROWS });
  });
});

describe('patternSparks sem letras', () => {
  it('glyphShare 0: todos só acendem, nenhuma vira letra', () => {
    const sparks = patternSparks(dotRows(), 11, 36, 0);

    expect(sparks.length).toBeGreaterThan(0);
    expect(sparks.every((s) => s.glyph === null)).toBe(true);
  });
});

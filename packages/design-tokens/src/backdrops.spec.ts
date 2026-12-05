import { describe, expect, it } from 'vitest';
import { BACKDROP_COLS, cipherField, dotRows, gridRows } from './backdrops';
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
});

import { describe, expect, it } from 'vitest';
import { AVATARS, getAvatar } from '../../src/ascii-avatar/avatars';

describe('getAvatar', () => {
  it('tem 128 avatares únicos e sem espaços nas bordas', () => {
    expect(AVATARS).toHaveLength(128);
    expect(new Set(AVATARS).size).toBe(128);
    for (const a of AVATARS) {
      expect(a).toBe(a.trim());
    }
  });

  it('mapeia índices numéricos com módulo', () => {
    expect(getAvatar(0)).toBe('^_^');
    expect(getAvatar(128)).toBe('^_^');
    expect(getAvatar(-1)).toBe('o_o');
  });

  it('é determinístico para ids string', () => {
    const id = '3f2b8c1e-9a4d-4f7e-8b21-6c0d5e9a1f33';
    expect(getAvatar(id)).toBe(getAvatar(id));
    expect(AVATARS).toContain(getAvatar(id));
  });

  it('distribui ids diferentes entre vários avatares', () => {
    const seen = new Set(Array.from({ length: 200 }, (_, i) => getAvatar(`user-${i}`)));
    expect(seen.size).toBeGreaterThan(60);
  });
});

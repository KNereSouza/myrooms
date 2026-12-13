import { describe, expect, it } from 'vitest';
import {
  applyThemePreference,
  readThemePreference,
  THEME_STORAGE_KEY,
} from '../../src/theme/theme';

function fakeRoot() {
  const attrs = new Map<string, string>();
  return {
    attrs,
    root: {
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      removeAttribute: (k: string) => attrs.delete(k),
    } as unknown as HTMLElement, // dublê mínimo: só os dois métodos usados
  };
}

describe('tema', () => {
  it('aplica tema fixo como data-theme', () => {
    const { attrs, root } = fakeRoot();
    applyThemePreference('dark', root);
    expect(attrs.get('data-theme')).toBe('dark');
  });

  it('system remove o atributo para seguir o SO', () => {
    const { attrs, root } = fakeRoot();
    applyThemePreference('light', root);
    applyThemePreference('system', root);
    expect(attrs.has('data-theme')).toBe(false);
  });

  it('valor salvo desconhecido cai em system', () => {
    expect(readThemePreference({ getItem: () => 'sepia' })).toBe('system');
    expect(readThemePreference({ getItem: () => null })).toBe('system');
    expect(readThemePreference({ getItem: (k) => (k === THEME_STORAGE_KEY ? 'dark' : null) })).toBe(
      'dark',
    );
  });
});

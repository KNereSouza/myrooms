import type { ThemePreference } from '@myrooms/design-tokens';

export const THEME_STORAGE_KEY = 'myrooms:theme';

const PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

/** Type guard para valores lidos do `localStorage` (podem ter sido editados à mão). */
export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (PREFERENCES as readonly string[]).includes(value);
}

/** Aplica a preferência no `<html>`: `data-theme` fixo, ou sem atributo para seguir o SO. */
export function applyThemePreference(pref: ThemePreference, root: HTMLElement): void {
  if (pref === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', pref);
  }
}

/** Lê a preferência salva; valores desconhecidos caem em `system`. */
export function readThemePreference(storage: Pick<Storage, 'getItem'>): ThemePreference {
  const raw = storage.getItem(THEME_STORAGE_KEY);
  return isThemePreference(raw) ? raw : 'system';
}

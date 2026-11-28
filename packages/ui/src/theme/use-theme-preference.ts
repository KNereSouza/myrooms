import type { ThemePreference } from '@myrooms/design-tokens';
import { useCallback, useEffect, useState } from 'react';
import { applyThemePreference, readThemePreference, THEME_STORAGE_KEY } from './theme';

/** Preferência de tema persistida em `localStorage` e aplicada no `<html>`. */
export function useThemePreference(): [ThemePreference, (pref: ThemePreference) => void] {
  const [pref, setPref] = useState<ThemePreference>(() => readThemePreference(localStorage));

  useEffect(() => {
    applyThemePreference(pref, document.documentElement);
  }, [pref]);

  const update = useCallback((next: ThemePreference) => {
    localStorage.setItem(THEME_STORAGE_KEY, next);
    setPref(next);
  }, []);

  return [pref, update];
}

/**
 * `react-native` no Storybook: o `react-native-web`, com `useColorScheme` ligado ao seletor de tema
 * do Storybook (`data-theme` no <html>) em vez de seguir o sistema.
 */
import { useSyncExternalStore } from 'react';

export * from 'react-native-web';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

const snapshot = (): 'light' | 'dark' =>
  document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

export function useColorScheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, snapshot, () => 'dark');
}

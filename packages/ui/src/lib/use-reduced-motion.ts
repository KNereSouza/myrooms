import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** O app pode forçar menos movimento (preferência "reduzir animações"): `<html data-motion="reduced">`. */
const forced = () => document.documentElement.dataset.motion === 'reduced';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion'],
  });
  return () => {
    media.removeEventListener('change', onChange);
    observer.disconnect();
  };
}

/** `true` quando o sistema ou a preferência do app pedem menos movimento: animações viram texto/estado final. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => forced() || window.matchMedia(QUERY).matches,
    () => false,
  );
}

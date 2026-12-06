import { NATIVE_WS_ORIGIN } from '@myrooms/shared-types';

/**
 * Cabeçalhos do handshake do WebSocket no React Native: o cookie da sessão e a origem do app.
 * Sem `origin` o RN manda a URL do server, que o gateway recusa (proteção contra CSWSH).
 */
export function nativeSocketHeaders(cookie: string): { cookie: string; origin: string } {
  return { cookie, origin: NATIVE_WS_ORIGIN };
}

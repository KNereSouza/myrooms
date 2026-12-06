/**
 * Contrato do SSO do desktop (`@better-auth/electron`, ADR 008), compartilhado pelo server e pelo
 * app. O scheme também está em `apps/desktop/electron-builder.yml` (`protocols`) — mude os dois.
 */
export const DESKTOP_AUTH = {
  /** Scheme do deep link (notação de domínio reverso; o mesmo `appId` do app). */
  scheme: 'dev.myrooms.desktop',
  /** `clientID` do plugin Electron no server, no app e no cookie `better-auth.<clientId>`. */
  clientId: 'electron',
  /** Caminho do deep link: `<scheme>://auth/callback#token=<código>`. */
  callbackPath: '/auth/callback',
  /** Página do server que devolve o navegador ao app depois do provedor. */
  returnPath: '/auth/desktop',
  /** Prefixo dos canais IPC do plugin entre main e preload. */
  channelPrefix: 'myrooms-auth',
} as const;

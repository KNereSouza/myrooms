import { app, type IpcMainInvokeEvent, session, shell } from 'electron';
import { mainEnv } from '../env';
import {
  isAllowedNavigation,
  isAllowedPermission,
  isAppUrl,
  isSafeExternalUrl,
  type PolicyContext,
} from './security-policy';

export const policy: PolicyContext = {
  devRendererUrl: mainEnv.ELECTRON_RENDERER_URL,
  apiUrl: mainEnv.VITE_API_URL,
};

/**
 * Endurecimento global (checklist de segurança do Electron): permissões mínimas, navegação
 * restrita, nenhuma janela nova, `openExternal` só para http(s) e nada de <webview>.
 */
export function applySecurityPolicy(): void {
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    callback(isAllowedPermission(permission, wc.getURL(), policy));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission) =>
    wc ? isAllowedPermission(permission, wc.getURL(), policy) : false,
  );

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!isAllowedNavigation(url, policy)) {
        event.preventDefault();
      }
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
    contents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
      return { action: 'deny' };
    });
  });
}

/** IPC: só aceita chamadas do próprio app (nunca de um frame de outra origem). */
export function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? '';
  if (!isAppUrl(url, policy)) {
    throw new Error(`IPC recusado de ${url || 'origem desconhecida'}`);
  }
}

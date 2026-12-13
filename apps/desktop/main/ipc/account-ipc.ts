import { createAccountApi } from '@myrooms/client-core';
import { ipcMain, powerMonitor } from 'electron';
import { authClient } from '../auth/auth';
import { IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { assertTrustedSender } from '../security/security';

/**
 * IPC de `/api/account/*` (sessões) e da troca do cofre, mais o tempo ocioso do sistema. O cookie
 * fica no main; validação e chamada HTTP são do `@myrooms/client-core` (as mesmas do mobile).
 */
export function registerAccountIpc(): void {
  const api = createAccountApi({
    fetch,
    baseUrl: mainEnv.VITE_API_URL,
    getCookie: () => authClient.getCookie(),
  });

  ipcMain.handle(IPC.accountSessions, (event) => {
    assertTrustedSender(event);
    return api.listSessions();
  });
  ipcMain.handle(IPC.accountRevokeSession, (event, id: string) => {
    assertTrustedSender(event);
    return api.revokeSession(id);
  });
  ipcMain.handle(IPC.accountRevokeOthers, (event) => {
    assertTrustedSender(event);
    return api.revokeOthers();
  });
  ipcMain.handle(IPC.accountChangeVault, (event, input: unknown) => {
    assertTrustedSender(event);
    // O client-core valida com o schema estrito; entrada fora do contrato vira 400 sem rede.
    return api.changeVault(input as Parameters<typeof api.changeVault>[0]);
  });
  ipcMain.handle(IPC.systemIdleSeconds, (event) => {
    assertTrustedSender(event);
    return powerMonitor.getSystemIdleTime();
  });
}

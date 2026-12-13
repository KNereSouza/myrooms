import { createCallsApi } from '@myrooms/client-core';
import { ipcMain } from 'electron';
import { authClient } from '../auth/auth';
import { IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { assertTrustedSender } from '../security/security';

/**
 * IPC das chamadas: o cookie da sessão fica no main, então o pedido do token e a lista de quem está
 * em chamada passam por aqui. A mídia (WebRTC) vai do renderer direto ao LiveKit, cifrada de ponta a
 * ponta: nenhum byte dela passa pelo main nem pelo servidor da API.
 */
export function registerCallsIpc(): void {
  const calls = createCallsApi({
    fetch,
    baseUrl: mainEnv.VITE_API_URL,
    getCookie: () => authClient.getCookie(),
  });

  ipcMain.handle(IPC.callsToken, (event, roomId: unknown, keyVersion: unknown) => {
    assertTrustedSender(event);
    return calls.token(String(roomId), Number(keyVersion));
  });
  ipcMain.handle(IPC.callsActive, (event) => {
    assertTrustedSender(event);
    return calls.active();
  });
}

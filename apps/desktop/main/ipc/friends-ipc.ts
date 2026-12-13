import { createFriendsApi } from '@myrooms/client-core';
import type { RespondFriendRequestInput } from '@myrooms/shared-types';
import { ipcMain } from 'electron';
import { authClient } from '../auth/auth';
import { IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { assertTrustedSender } from '../security/security';

/**
 * IPC de `/api/friends/*`. O cookie fica no main; a validação de entrada e saída e a chamada HTTP
 * são do `@myrooms/client-core` (as mesmas do mobile). A regra mora no servidor.
 */
export function registerFriendsIpc(): void {
  const api = createFriendsApi({
    fetch,
    baseUrl: mainEnv.VITE_API_URL,
    getCookie: () => authClient.getCookie(),
  });

  ipcMain.handle(IPC.friendsList, (event) => {
    assertTrustedSender(event);
    return api.list();
  });
  ipcMain.handle(IPC.friendsRequest, (event, email: string) => {
    assertTrustedSender(event);
    return api.request(email);
  });
  ipcMain.handle(
    IPC.friendsRespond,
    (event, id: string, action: RespondFriendRequestInput['action']) => {
      assertTrustedSender(event);
      return api.respond(id, action);
    },
  );
  ipcMain.handle(IPC.friendsRemove, (event, id: string) => {
    assertTrustedSender(event);
    return api.remove(id);
  });
}

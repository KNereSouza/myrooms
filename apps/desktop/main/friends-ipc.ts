import {
  friendshipSchema,
  friendsListSchema,
  respondFriendRequestInputSchema,
  sendFriendRequestInputSchema,
  uuidSchema,
} from '@myrooms/shared-types';
import { ipcMain } from 'electron';
import { apiCall } from './api-call';
import { authClient } from './auth';
import { IPC } from './bridge-types';
import { mainEnv } from './env';
import { assertTrustedSender } from './security';

const call = <T>(path: string, init: RequestInit, schema: Parameters<typeof apiCall<T>>[3]) =>
  apiCall(
    fetch,
    `${mainEnv.VITE_API_URL}/api/friends${path}`,
    {
      ...init,
      headers: {
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        cookie: authClient.getCookie(),
      },
    },
    schema,
  );

/**
 * IPC de `/api/friends/*`. O cookie fica no main; entradas e saídas passam pelos mesmos schemas do
 * servidor (`@myrooms/shared-types`). A regra mora no servidor: aqui só se repassa.
 */
export function registerFriendsIpc(): void {
  ipcMain.handle(IPC.friendsList, (event) => {
    assertTrustedSender(event);
    return call('', { method: 'GET' }, friendsListSchema);
  });

  ipcMain.handle(IPC.friendsRequest, (event, raw: unknown) => {
    assertTrustedSender(event);
    const body = sendFriendRequestInputSchema.parse({ addresseeEmail: raw });
    return call('/requests', { method: 'POST', body: JSON.stringify(body) }, friendshipSchema);
  });

  ipcMain.handle(IPC.friendsRespond, (event, rawId: unknown, rawAction: unknown) => {
    assertTrustedSender(event);
    const id = uuidSchema.parse(rawId);
    const body = respondFriendRequestInputSchema.parse({ action: rawAction });
    return call(`/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, friendshipSchema);
  });

  ipcMain.handle(IPC.friendsRemove, (event, rawId: unknown) => {
    assertTrustedSender(event);
    return call(`/${uuidSchema.parse(rawId)}`, { method: 'DELETE' }, null);
  });
}

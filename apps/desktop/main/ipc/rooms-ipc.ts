import { createRoomsApi } from '@myrooms/client-core';
import type { ChangeMembersInput, CreateRoomInput } from '@myrooms/shared-types';
import { ipcMain } from 'electron';
import { authClient } from '../auth/auth';
import { IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { assertTrustedSender } from '../security/security';

/**
 * IPC de `/api/rooms/*`. O cookie fica no main; a validação de entrada e saída e a chamada HTTP são
 * do `@myrooms/client-core` (as mesmas do mobile). Só passam envelopes cifrados: o servidor nunca
 * vê texto claro nem RoomKey.
 */
export function registerRoomsIpc(): void {
  const api = createRoomsApi({
    fetch,
    baseUrl: mainEnv.VITE_API_URL,
    getCookie: () => authClient.getCookie(),
  });

  ipcMain.handle(IPC.roomsList, (event) => {
    assertTrustedSender(event);
    return api.list();
  });
  ipcMain.handle(IPC.roomsOpen, (event, id: string) => {
    assertTrustedSender(event);
    return api.open(id);
  });
  ipcMain.handle(IPC.roomsCreate, (event, input: CreateRoomInput) => {
    assertTrustedSender(event);
    return api.create(input);
  });
  ipcMain.handle(IPC.roomsChangeMembers, (event, id: string, input: ChangeMembersInput) => {
    assertTrustedSender(event);
    return api.changeMembers(id, input);
  });
  ipcMain.handle(IPC.roomsRemove, (event, id: string) => {
    assertTrustedSender(event);
    return api.remove(id);
  });
  ipcMain.handle(IPC.roomsMarkRead, (event, id: string) => {
    assertTrustedSender(event);
    return api.markRead(id);
  });
  ipcMain.handle(
    IPC.roomsHistory,
    (event, id: string, query: { before?: string; limit?: number }) => {
      assertTrustedSender(event);
      return api.history(id, query);
    },
  );
}

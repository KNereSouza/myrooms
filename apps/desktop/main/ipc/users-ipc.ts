import {
  type Me,
  meSchema,
  type UploadKeysInput,
  uploadKeysInputSchema,
} from '@myrooms/shared-types';
import { ipcMain } from 'electron';
import { authClient } from '../auth/auth';
import { type ApiResult, IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { assertTrustedSender } from '../security/security';

async function usersRequest(path: string, init: RequestInit = {}): Promise<Response> {
  return await fetch(`${mainEnv.VITE_API_URL}/api/users${path}`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), cookie: authClient.getCookie() },
  });
}

/**
 * IPC de `/api/users/*`. O cookie de sessão vive só no main: o renderer pede e recebe o resultado,
 * validado com os mesmos schemas do server (`@myrooms/shared-types`).
 */
export function registerUsersIpc(): void {
  ipcMain.handle(IPC.usersMe, async (event): Promise<ApiResult<Me>> => {
    assertTrustedSender(event);
    try {
      const res = await usersRequest('/me');
      if (!res.ok) {
        return { ok: false, status: res.status };
      }
      return { ok: true, data: meSchema.parse(await res.json()) };
    } catch {
      return { ok: false, status: null };
    }
  });

  ipcMain.handle(IPC.usersUploadKeys, async (event, raw: unknown): Promise<ApiResult<null>> => {
    assertTrustedSender(event);
    const keys: UploadKeysInput = uploadKeysInputSchema.parse(raw);
    try {
      const res = await usersRequest('/me/keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(keys),
      });
      return res.ok ? { ok: true, data: null } : { ok: false, status: res.status };
    } catch {
      return { ok: false, status: null };
    }
  });
}

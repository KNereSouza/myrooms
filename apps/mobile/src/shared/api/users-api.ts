import {
  type Me,
  meSchema,
  type UploadKeysInput,
  uploadKeysInputSchema,
} from '@myrooms/shared-types';
import { authClient } from './auth-client';
import { API_URL } from './config';

/** Falha HTTP na feature `users`; o `status` escolhe a mensagem (`keysErrorMessage`/`unlockErrorMessage`). */
export class UsersApiError extends Error {
  override readonly name = 'UsersApiError';
  constructor(readonly status: number) {
    super(`USERS_API_${status}`);
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API_URL}/api/users${path}`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), cookie: await authClient.getCookie() },
  });
  if (!res.ok) {
    throw new UsersApiError(res.status);
  }
  return res;
}

/** Perfil + cofre (`GET /api/users/me`). Usado para desbloquear num aparelho novo. */
export async function fetchMe(): Promise<Me> {
  const res = await request('/me');
  return meSchema.parse(await res.json());
}

/** Envia o cofre E2EE (só público ou cifrado). O servidor confere com `validateKeyUpload`. */
export async function uploadKeys(input: UploadKeysInput): Promise<void> {
  const body = uploadKeysInputSchema.parse(input);
  await request('/me/keys', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

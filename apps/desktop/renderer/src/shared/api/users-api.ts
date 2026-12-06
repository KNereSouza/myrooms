import {
  type Me,
  meSchema,
  type UploadKeysInput,
  uploadKeysInputSchema,
} from '@myrooms/shared-types';
import { API_URL } from './config';

/** Falha HTTP na feature `users`; o `status` escolhe a mensagem (`keysErrorMessage`/`unlockErrorMessage`). */
export class UsersApiError extends Error {
  override readonly name = 'UsersApiError';
  constructor(readonly status: number) {
    super(`USERS_API_${status}`);
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API_URL}/api/users${path}`, { credentials: 'include', ...init });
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

/**
 * Envia o cofre E2EE (só público ou cifrado — ver security-e2ee.md). O servidor confere as mesmas
 * regras com `validateKeyUpload`.
 */
export async function uploadKeys(input: UploadKeysInput): Promise<void> {
  const body = uploadKeysInputSchema.parse(input);
  await request('/me/keys', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

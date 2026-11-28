import { type UploadKeysInput, uploadKeysInputSchema } from '@myrooms/shared-types';
import { authClient } from './auth-client';
import { API_URL } from './config';

/** Falha HTTP ao enviar as chaves; o `status` escolhe a mensagem (`keysErrorMessage`). */
export class KeysApiError extends Error {
  override readonly name = 'KeysApiError';
  constructor(readonly status: number) {
    super(`KEYS_API_${status}`);
  }
}

/** Envia o material E2EE (só público ou cifrado). Endpoint da feature `users`. */
export async function uploadKeys(input: UploadKeysInput): Promise<void> {
  const body = uploadKeysInputSchema.parse(input);
  const res = await fetch(`${API_URL}/api/users/me/keys`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: await authClient.getCookie() },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new KeysApiError(res.status);
  }
}

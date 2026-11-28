import { type UploadKeysInput, uploadKeysInputSchema } from '@myrooms/shared-types';
import { API_URL } from './config';

/** Falha HTTP ao enviar as chaves; o `status` escolhe a mensagem (`keysErrorMessage`). */
export class KeysApiError extends Error {
  override readonly name = 'KeysApiError';
  constructor(readonly status: number) {
    super(`KEYS_API_${status}`);
  }
}

/**
 * Envia o material E2EE do usuário (só público ou cifrado — ver security-e2ee.md).
 * Endpoint da feature `users` no server (`POST /api/users/me/keys`).
 */
export async function uploadKeys(input: UploadKeysInput): Promise<void> {
  const body = uploadKeysInputSchema.parse(input);
  const res = await fetch(`${API_URL}/api/users/me/keys`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new KeysApiError(res.status);
  }
}

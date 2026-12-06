import type { Me, UploadKeysInput } from '@myrooms/shared-types';

/** Falha HTTP na feature `users`; o `status` escolhe a mensagem (`keysErrorMessage`/`unlockErrorMessage`). */
export class UsersApiError extends Error {
  override readonly name = 'UsersApiError';
  constructor(readonly status: number | null) {
    super(`USERS_API_${status ?? 'NETWORK'}`);
  }
}

/** Perfil + cofre (`GET /api/users/me`), via main. Usado para desbloquear num aparelho novo. */
export async function fetchMe(): Promise<Me> {
  const result = await window.myrooms.users.me();
  if (!result.ok) {
    throw new UsersApiError(result.status);
  }
  return result.data;
}

/** Envia o cofre E2EE (só público ou cifrado), via main. O servidor confere o protocolo. */
export async function uploadKeys(keys: UploadKeysInput): Promise<void> {
  const result = await window.myrooms.users.uploadKeys(keys);
  if (!result.ok) {
    throw new UsersApiError(result.status);
  }
}

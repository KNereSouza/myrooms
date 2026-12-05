import {
  type AllowedEmail,
  allowedEmailSchema,
  type CreateAllowedEmailInput,
} from '@myrooms/shared-types';
import { z } from 'zod';
import { apiRequest } from '../../shared/api/index';

const listSchema = z.array(allowedEmailSchema);

/** `GET /api/admin/allowlist`. */
export async function fetchAllowlist(): Promise<AllowedEmail[]> {
  return (await apiRequest('/api/admin/allowlist', {}, listSchema)) ?? [];
}

/** `POST /api/admin/allowlist`. */
export async function inviteEmail(
  input: CreateAllowedEmailInput,
): Promise<AllowedEmail | undefined> {
  return await apiRequest(
    '/api/admin/allowlist',
    { method: 'POST', body: input },
    allowedEmailSchema,
  );
}

/** `DELETE /api/admin/allowlist/:id`. */
export async function removeEmail(id: string): Promise<void> {
  await apiRequest(`/api/admin/allowlist/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

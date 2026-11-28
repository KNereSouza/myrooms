import type { Role } from '@myrooms/shared-types';

export interface AllowlistEntry {
  email: string;
  role: Role;
}

export type AllowlistLookup = (email: string) => Promise<AllowlistEntry | null>;

/** E-mail fora de `allowed_emails`: o cadastro é recusado (vira 403 no Better Auth). */
export class EmailNotAllowedError extends Error {
  override readonly name = 'EmailNotAllowedError';
  constructor() {
    super('EMAIL_NOT_ALLOWED');
  }
}

/** Forma canônica de e-mail para comparar com a allowlist (sem espaços, minúsculo). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Regra de negócio do cadastro restrito: só e-mails presentes em `allowed_emails`
 * podem criar conta. Retorna o papel que o novo usuário deve receber.
 */
export async function resolveAllowedRole(email: string, lookup: AllowlistLookup): Promise<Role> {
  const entry = await lookup(normalizeEmail(email));
  if (!entry) {
    throw new EmailNotAllowedError();
  }
  return entry.role;
}

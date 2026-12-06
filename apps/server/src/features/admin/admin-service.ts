import {
  type AllowedEmail,
  createAllowedEmailInputSchema,
  uuidSchema,
} from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { AllowlistStore } from './allowlist-store';

export interface Actor {
  id: string;
  email: string;
}

/**
 * Regras da allowlist. Ela só controla **quem pode criar conta**: remover um e-mail não apaga
 * nem bane uma conta que já existe (isso é feito pelo plugin admin do Better Auth).
 */
export function createAdminService(deps: { allowlist: AllowlistStore }) {
  return {
    listAllowlist(): Promise<AllowedEmail[]> {
      return deps.allowlist.list();
    },

    async invite(actor: Actor, input: unknown): Promise<AllowedEmail> {
      const parsed = createAllowedEmailInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
      }
      const created = await deps.allowlist.insert({ ...parsed.data, addedBy: actor.id });
      if (!created) {
        throw new HttpError(409, 'EMAIL_ALREADY_ALLOWED', 'este e-mail já está na lista');
      }
      return created;
    },

    async remove(actor: Actor, id: unknown): Promise<void> {
      const parsedId = uuidSchema.safeParse(id);
      if (!parsedId.success) {
        throw new HttpError(404, 'NOT_FOUND', 'e-mail não está na lista');
      }
      const entry = await deps.allowlist.findById(parsedId.data);
      if (!entry) {
        throw new HttpError(404, 'NOT_FOUND', 'e-mail não está na lista');
      }
      // Evita trancar o painel: o admin não tira o próprio acesso.
      if (entry.email === actor.email.trim().toLowerCase()) {
        throw new HttpError(
          409,
          'CANNOT_REMOVE_SELF',
          'você não pode remover o seu próprio e-mail',
        );
      }
      await deps.allowlist.remove(entry.id);
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;

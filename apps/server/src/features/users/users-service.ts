import { type UploadKeysInput, uploadKeysInputSchema } from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { KeysStore } from './keys-store';

/** Regras do material E2EE do usuário. */
export function createUsersService(deps: { keys: KeysStore }) {
  return {
    /**
     * Onboarding E2EE: aceita as chaves uma única vez. Trocar a identidade exige um fluxo de
     * reset explícito (nova identidade + re-convite às salas), nunca uma sobrescrita silenciosa.
     */
    async uploadKeys(userId: string, input: unknown): Promise<void> {
      const parsed = uploadKeysInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
      }
      const keys: UploadKeysInput = parsed.data;
      const saved = await deps.keys.setIfEmpty(userId, keys);
      if (!saved) {
        throw new HttpError(409, 'KEYS_ALREADY_SET', 'as chaves deste usuário já existem');
      }
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;

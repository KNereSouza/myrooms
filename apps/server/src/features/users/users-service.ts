import { validateKeyUpload } from '@myrooms/crypto-core';
import {
  changeVaultInputSchema,
  type Me,
  meSchema,
  type UploadKeysInput,
  uploadKeysInputSchema,
} from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { UsersStore } from './users-store';

/** Regras do usuário logado e do seu material E2EE. */
export function createUsersService(deps: { users: UsersStore }) {
  return {
    /**
     * Perfil + cofre (`GET /api/users/me`). O cofre só é útil com a frase-senha, que nunca sai do
     * aparelho; é o que permite desbloquear num dispositivo novo.
     */
    async getMe(userId: string): Promise<Me> {
      const record = await deps.users.findMe(userId);
      if (!record) {
        throw new HttpError(404, 'NOT_FOUND', 'usuário não encontrado');
      }
      return meSchema.parse({ ...record, createdAt: record.createdAt.toISOString() });
    },

    /**
     * Onboarding E2EE: aceita o cofre uma única vez. Trocar a identidade exige um fluxo de reset
     * explícito (nova identidade + re-convite às salas), nunca uma sobrescrita silenciosa.
     *
     * Duas camadas, as mesmas do cliente: o schema Zod confere o formato e o `validateKeyUpload`
     * (`@myrooms/crypto-core`) confere o protocolo — chave pública P-256 válida, salt, custo do
     * KDF e tamanho do cofre.
     */
    async uploadKeys(userId: string, input: unknown): Promise<void> {
      const parsed = uploadKeysInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
      }
      const keys: UploadKeysInput = parsed.data;
      const invalid = await validateKeyUpload(keys);
      if (invalid) {
        throw new HttpError(400, 'INVALID_KEYS', invalid);
      }
      const saved = await deps.users.setKeysIfEmpty(userId, keys);
      if (!saved) {
        throw new HttpError(409, 'KEYS_ALREADY_SET', 'as chaves deste usuário já existem');
      }
    },

    /**
     * Troca da frase-senha: só o cofre muda (a chave pública fica). O servidor não vê a frase;
     * confere o que recebe contra a chave pública já gravada (`validateKeyUpload`) e só grava se o
     * cofre atual ainda for o que o cliente diz (`VAULT_CHANGED` se outro aparelho trocou antes).
     */
    async changeVault(userId: string, input: unknown): Promise<void> {
      const parsed = changeVaultInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
      }
      const { currentEncryptedPrivateKey, ...next } = parsed.data;
      const me = await deps.users.findMe(userId);
      if (!me) {
        throw new HttpError(404, 'NOT_FOUND', 'usuário não encontrado');
      }
      if (!me.publicKey || !me.encryptedPrivateKey) {
        throw new HttpError(409, 'KEYS_NOT_SET', 'este usuário ainda não criou a frase-senha');
      }
      const invalid = await validateKeyUpload({ publicKey: me.publicKey, ...next });
      if (invalid) {
        throw new HttpError(400, 'INVALID_KEYS', invalid);
      }
      if (!(await deps.users.replaceVault(userId, currentEncryptedPrivateKey, next))) {
        throw new HttpError(409, 'VAULT_CHANGED', 'a frase-senha foi trocada em outro aparelho');
      }
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;

import { decryptBytes, encryptBytes } from './aes-gcm';
import { AES_GCM_IV_BYTES } from './constants';
import { concatBytes, fromBase64, toBase64 } from './encoding';
import type { KeyVault } from './identity-bundle';
import {
  DEFAULT_KDF_PARAMS,
  deriveKeyFromPassphrase,
  generateSalt,
  parseKdfParams,
  serializeKdfParams,
  validatePassphrase,
} from './passphrase';

export type PassphraseChangeFailure = 'WRONG_CURRENT' | 'WEAK_NEW' | 'SAME_AS_CURRENT';

/** Erro de uma troca de frase-senha. `message` já vem na voz da marca, pronta para a tela. */
export class PassphraseChangeError extends Error {
  readonly code: PassphraseChangeFailure;

  constructor(code: PassphraseChangeFailure, message: string) {
    super(message);
    this.name = 'PassphraseChangeError';
    this.code = code;
  }
}

/** O que o servidor recebe em `PUT /api/users/me/vault`: só material cifrado, nada de chave pública. */
export interface ChangedVault {
  encryptedPrivateKey: string;
  keySalt: string;
  keyParams: string;
  /** O cofre de antes: o servidor só troca se ainda for este (outro aparelho pode ter trocado). */
  currentEncryptedPrivateKey: string;
}

export interface ChangePassphraseInput {
  current: string;
  next: string;
  vault: KeyVault;
}

/**
 * Troca a frase-senha: abre o cofre com a frase atual e o tranca de novo com uma KEK derivada da
 * frase nova (salt novo, parâmetros atuais). **A chave privada e a pública não mudam**: os
 * envelopes das RoomKeys continuam válidos. Roda só no cliente; a frase nunca sai do aparelho.
 *
 * Lança `PassphraseChangeError`: frase nova fraca (mesma regra do onboarding), igual à atual
 * (comparação em NFKC) ou frase atual errada.
 */
export async function changePassphrase(input: ChangePassphraseInput): Promise<ChangedVault> {
  const weak = validatePassphrase(input.next);
  if (weak) {
    throw new PassphraseChangeError('WEAK_NEW', weak);
  }
  if (input.current.normalize('NFKC') === input.next.normalize('NFKC')) {
    throw new PassphraseChangeError(
      'SAME_AS_CURRENT',
      'escolha uma frase-senha diferente da atual',
    );
  }

  const blob = fromBase64(input.vault.encryptedPrivateKey);
  const oldKek = await deriveKeyFromPassphrase(
    input.current,
    fromBase64(input.vault.keySalt),
    parseKdfParams(input.vault.keyParams),
  );
  let pkcs8: Uint8Array<ArrayBuffer>;
  try {
    pkcs8 = await decryptBytes(
      oldKek,
      blob.slice(0, AES_GCM_IV_BYTES),
      blob.slice(AES_GCM_IV_BYTES),
    );
  } catch {
    throw new PassphraseChangeError('WRONG_CURRENT', 'a frase-senha atual está incorreta');
  }

  try {
    const salt = generateSalt();
    const newKek = await deriveKeyFromPassphrase(input.next, salt, DEFAULT_KDF_PARAMS);
    const { iv, ciphertext } = await encryptBytes(newKek, pkcs8);
    return {
      encryptedPrivateKey: toBase64(concatBytes(iv, ciphertext)),
      keySalt: toBase64(salt),
      keyParams: serializeKdfParams(DEFAULT_KDF_PARAMS),
      currentEncryptedPrivateKey: input.vault.encryptedPrivateKey,
    };
  } finally {
    pkcs8.fill(0);
  }
}

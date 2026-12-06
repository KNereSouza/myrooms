import { fromBase64, toBase64 } from './encoding';
import {
  decryptPrivateKey,
  encryptPrivateKey,
  exportPublicKey,
  generateIdentityKeyPair,
} from './identity';
import {
  DEFAULT_KDF_PARAMS,
  deriveKeyFromPassphrase,
  generateSalt,
  type KdfParams,
  parseKdfParams,
  serializeKdfParams,
} from './passphrase';

export interface IdentityBundle {
  /** Payload para o servidor (`uploadKeysInputSchema`): só material público ou cifrado. */
  upload: { publicKey: string; encryptedPrivateKey: string; keySalt: string; keyParams: string };
  /** Chave privada ECDH em memória. Nunca persista nem envie. */
  privateKey: CryptoKey;
}

/**
 * Onboarding E2EE (primeiro dispositivo): gera a identidade ECDH P-256 e tranca a chave privada
 * com a KEK derivada da frase-senha. Ver `.agents/skills/e2ee-protocol/SKILL.md`.
 */
export async function createIdentityBundle(
  passphrase: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<IdentityBundle> {
  const salt = generateSalt();
  const kek = await deriveKeyFromPassphrase(passphrase, salt, params);
  const identity = await generateIdentityKeyPair();
  return {
    upload: {
      publicKey: await exportPublicKey(identity.publicKey),
      encryptedPrivateKey: await encryptPrivateKey(identity.privateKey, kek),
      keySalt: toBase64(salt),
      keyParams: serializeKdfParams(params),
    },
    privateKey: identity.privateKey,
  };
}

/** O cofre como vem do servidor (`GET /api/users/me`). */
export interface KeyVault {
  encryptedPrivateKey: string;
  keySalt: string;
  /** `null` = cofre anterior ao versionamento dos parâmetros. */
  keyParams: string | null;
}

/**
 * Desbloqueio num aparelho novo: abre o cofre com a frase-senha. Lança se a frase estiver errada
 * (a tag do AES-GCM não confere) — mostre "frase-senha incorreta", nunca um fallback.
 */
export async function unlockIdentity(passphrase: string, vault: KeyVault): Promise<CryptoKey> {
  const kek = await deriveKeyFromPassphrase(
    passphrase,
    fromBase64(vault.keySalt),
    parseKdfParams(vault.keyParams),
  );
  return decryptPrivateKey(vault.encryptedPrivateKey, kek);
}

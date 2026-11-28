import { toBase64 } from './encoding';
import { encryptPrivateKey, exportPublicKey, generateIdentityKeyPair } from './identity';
import { deriveKeyFromPin, generateSalt } from './pin';

export interface IdentityBundle {
  /** Payload para o servidor (`uploadKeysInputSchema`): só material público ou cifrado. */
  upload: { publicKey: string; encryptedPrivateKey: string; keySalt: string };
  /** Chave privada ECDH em memória. Nunca persista nem envie. */
  privateKey: CryptoKey;
}

/**
 * Onboarding E2EE (primeiro dispositivo): gera a identidade ECDH P-256 e cifra a chave privada
 * com a KEK derivada do PIN mestre. Ver `.agents/skills/e2ee-protocol/SKILL.md`.
 */
export async function createIdentityBundle(
  pin: string,
  iterations?: number,
): Promise<IdentityBundle> {
  const salt = generateSalt();
  const kek = await deriveKeyFromPin(pin, salt, iterations);
  const identity = await generateIdentityKeyPair();
  return {
    upload: {
      publicKey: await exportPublicKey(identity.publicKey),
      encryptedPrivateKey: await encryptPrivateKey(identity.privateKey, kek),
      keySalt: toBase64(salt),
    },
    privateKey: identity.privateKey,
  };
}

import { decryptBytes, encryptBytes } from './aes-gcm';
import { AES_GCM_IV_BYTES, ECDH_CURVE } from './constants';
import { concatBytes, fromBase64, toBase64 } from './encoding';
import { subtle } from './runtime';

const ECDH_PARAMS: EcKeyImportParams = { name: 'ECDH', namedCurve: ECDH_CURVE };

/** Par de chaves de identidade ECDH P-256 do usuário. */
export function generateIdentityKeyPair(): Promise<CryptoKeyPair> {
  return subtle().generateKey(ECDH_PARAMS, true, ['deriveKey', 'deriveBits']);
}

/** Exporta a chave pública em SPKI/Base64 (campo `users.public_key`). */
export async function exportPublicKey(key: CryptoKey): Promise<string> {
  return toBase64(new Uint8Array(await subtle().exportKey('spki', key)));
}

/** Importa a chave pública de outro usuário (`users.public_key`) para selar RoomKeys para ele. */
export function importPublicKey(spkiBase64: string): Promise<CryptoKey> {
  return subtle().importKey('spki', fromBase64(spkiBase64), ECDH_PARAMS, true, []);
}

/**
 * Cifra a chave privada (PKCS#8) com a KEK derivada do PIN.
 * Formato Base64 de `iv(12) || ciphertext+tag` (campo `users.encrypted_private_key`).
 */
export async function encryptPrivateKey(privateKey: CryptoKey, kek: CryptoKey): Promise<string> {
  const pkcs8 = new Uint8Array(await subtle().exportKey('pkcs8', privateKey));
  const { iv, ciphertext } = await encryptBytes(kek, pkcs8);
  pkcs8.fill(0);
  return toBase64(concatBytes(iv, ciphertext));
}

/**
 * Recupera a chave privada com a KEK do PIN (novo dispositivo). PIN errado = erro. A chave volta
 * não extraível.
 */
export async function decryptPrivateKey(encrypted: string, kek: CryptoKey): Promise<CryptoKey> {
  const blob = fromBase64(encrypted);
  const iv = blob.slice(0, AES_GCM_IV_BYTES);
  const ciphertext = blob.slice(AES_GCM_IV_BYTES);
  const pkcs8 = await decryptBytes(kek, iv, ciphertext);
  try {
    return await subtle().importKey('pkcs8', pkcs8, ECDH_PARAMS, false, [
      'deriveKey',
      'deriveBits',
    ]);
  } finally {
    pkcs8.fill(0);
  }
}

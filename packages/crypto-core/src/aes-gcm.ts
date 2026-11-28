import { AES_GCM_IV_BYTES, AES_GCM_TAG_BITS, AES_KEY_BITS } from './constants';
import { fromBase64, toBase64, utf8Decode, utf8Encode } from './encoding';
import { randomBytes, subtle } from './runtime';

export interface EncryptedPayload {
  /** IV de 12 bytes, Base64. Único por cifragem — nunca reutilize com a mesma chave. */
  iv: string;
  /** Ciphertext + tag GCM de 16 bytes, Base64. */
  ciphertext: string;
}

/** Gera uma chave simétrica AES-256-GCM (ex.: RoomKey ou chave de anexo). */
export function generateAesKey(extractable = true): Promise<CryptoKey> {
  return subtle().generateKey({ name: 'AES-GCM', length: AES_KEY_BITS }, extractable, [
    'encrypt',
    'decrypt',
  ]);
}

/**
 * Bytes crus da chave AES (para selar a RoomKey ou guardar a FileKey no meta cifrado). Zere após o
 * uso.
 */
export async function exportAesKey(key: CryptoKey): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await subtle().exportKey('raw', key));
}

/** Importa uma chave AES-256 crua; recusa tamanhos diferentes de 32 bytes. */
export function importAesKey(
  raw: Uint8Array<ArrayBuffer>,
  extractable = false,
): Promise<CryptoKey> {
  if (raw.length !== AES_KEY_BITS / 8) {
    throw new Error(`Chave AES inválida: esperado ${AES_KEY_BITS / 8} bytes`);
  }
  return subtle().importKey('raw', raw, { name: 'AES-GCM' }, extractable, ['encrypt', 'decrypt']);
}

/**
 * Cifra com AES-256-GCM e um IV aleatório novo de 12 bytes. `additionalData` é autenticado, não
 * cifrado.
 */
export async function encryptBytes(
  key: CryptoKey,
  plaintext: Uint8Array<ArrayBuffer>,
  additionalData?: Uint8Array<ArrayBuffer>,
): Promise<{ iv: Uint8Array<ArrayBuffer>; ciphertext: Uint8Array<ArrayBuffer> }> {
  const iv = randomBytes(AES_GCM_IV_BYTES);
  const params: AesGcmParams = { name: 'AES-GCM', iv, tagLength: AES_GCM_TAG_BITS };
  if (additionalData) {
    params.additionalData = additionalData;
  }
  const ciphertext = new Uint8Array(await subtle().encrypt(params, key, plaintext));
  return { iv, ciphertext };
}

/**
 * Decifra AES-256-GCM. Lança se a tag não confere (chave errada ou dado adulterado): nunca há
 * fallback.
 */
export async function decryptBytes(
  key: CryptoKey,
  iv: Uint8Array<ArrayBuffer>,
  ciphertext: Uint8Array<ArrayBuffer>,
  additionalData?: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  if (iv.length !== AES_GCM_IV_BYTES) {
    throw new Error(`IV inválido: esperado ${AES_GCM_IV_BYTES} bytes`);
  }
  const params: AesGcmParams = { name: 'AES-GCM', iv, tagLength: AES_GCM_TAG_BITS };
  if (additionalData) {
    params.additionalData = additionalData;
  }
  return new Uint8Array(await subtle().decrypt(params, key, ciphertext));
}

/** Cifra texto UTF-8 (ex.: corpo de mensagem) com a RoomKey. */
export async function encryptText(key: CryptoKey, plaintext: string): Promise<EncryptedPayload> {
  const { iv, ciphertext } = await encryptBytes(key, utf8Encode(plaintext));
  return { iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
}

/** Inverso de `encryptText`. */
export async function decryptText(key: CryptoKey, payload: EncryptedPayload): Promise<string> {
  const plain = await decryptBytes(key, fromBase64(payload.iv), fromBase64(payload.ciphertext));
  return utf8Decode(plain);
}

import { decryptBytes, encryptBytes, exportAesKey, importAesKey } from './aes-gcm';
import {
  AES_GCM_IV_BYTES,
  AES_KEY_BITS,
  ECDH_CURVE,
  ECDH_RAW_PUBLIC_KEY_BYTES,
  HKDF_INFO_ROOM_KEY,
  PROTOCOL_VERSION,
} from './constants';
import { concatBytes, fromBase64, toBase64, utf8Encode } from './encoding';
import { subtle } from './runtime';

const ECDH_PARAMS: EcKeyImportParams = { name: 'ECDH', namedCurve: ECDH_CURVE };

async function deriveWrapKey(
  privateKey: CryptoKey,
  publicKey: CryptoKey,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const shared = await subtle().deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const hkdfKey = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf8Encode(HKDF_INFO_ROOM_KEY) },
    hkdfKey,
    { name: 'AES-GCM', length: AES_KEY_BITS },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Sela a RoomKey para um destinatário (ECIES: ECDH P-256 efêmero + HKDF-SHA256 + AES-256-GCM).
 * Envelope Base64: `version(1) || ephemeralPub(65) || iv(12) || ciphertext+tag`.
 * Resultado vai para `room_members.encrypted_room_key`.
 */
export async function sealRoomKey(
  roomKey: CryptoKey,
  recipientPublicKey: CryptoKey,
): Promise<string> {
  const ephemeral = await subtle().generateKey(ECDH_PARAMS, true, ['deriveBits']);
  const ephemeralPub = new Uint8Array(await subtle().exportKey('raw', ephemeral.publicKey));
  const wrapKey = await deriveWrapKey(ephemeral.privateKey, recipientPublicKey, ephemeralPub);
  const raw = await exportAesKey(roomKey);
  const version = new Uint8Array([PROTOCOL_VERSION]);
  const { iv, ciphertext } = await encryptBytes(wrapKey, raw, version);
  raw.fill(0);
  return toBase64(concatBytes(version, ephemeralPub, iv, ciphertext));
}

/**
 * Abre um envelope de RoomKey com a chave privada do destinatário. Lança se não for para ele ou se
 * foi adulterado.
 */
export async function openRoomKey(
  envelope: string,
  recipientPrivateKey: CryptoKey,
): Promise<CryptoKey> {
  const blob = fromBase64(envelope);
  const version = blob.slice(0, 1);
  if (version[0] !== PROTOCOL_VERSION) {
    throw new Error(`Versão de envelope não suportada: ${String(version[0])}`);
  }
  const ivStart = 1 + ECDH_RAW_PUBLIC_KEY_BYTES;
  const ciphertextStart = ivStart + AES_GCM_IV_BYTES;
  const ephemeralPub = blob.slice(1, ivStart);
  const iv = blob.slice(ivStart, ciphertextStart);
  const ciphertext = blob.slice(ciphertextStart);
  const ephemeralKey = await subtle().importKey('raw', ephemeralPub, ECDH_PARAMS, false, []);
  const wrapKey = await deriveWrapKey(recipientPrivateKey, ephemeralKey, ephemeralPub);
  const raw = await decryptBytes(wrapKey, iv, ciphertext, version);
  try {
    return await importAesKey(raw, true);
  } finally {
    raw.fill(0);
  }
}

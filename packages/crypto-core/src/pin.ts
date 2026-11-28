import { AES_KEY_BITS, PBKDF2_HASH, PBKDF2_ITERATIONS, SALT_BYTES } from './constants';
import { utf8Encode } from './encoding';
import { randomBytes, subtle } from './runtime';

export function generateSalt(): Uint8Array<ArrayBuffer> {
  return randomBytes(SALT_BYTES);
}

/**
 * Deriva a chave mestra (KEK) a partir do PIN do usuário via PBKDF2-SHA256.
 * A KEK nunca sai do dispositivo e não é extraível.
 */
export async function deriveKeyFromPin(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  if (pin.length < 6) throw new Error('PIN mestre deve ter ao menos 6 caracteres');
  if (salt.length < SALT_BYTES) throw new Error(`Salt deve ter ao menos ${SALT_BYTES} bytes`);
  const baseKey = await subtle().importKey(
    'raw',
    utf8Encode(pin.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: PBKDF2_HASH, salt, iterations },
    baseKey,
    { name: 'AES-GCM', length: AES_KEY_BITS },
    false,
    ['encrypt', 'decrypt'],
  );
}

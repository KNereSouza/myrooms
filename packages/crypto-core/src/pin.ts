import {
  AES_KEY_BITS,
  PBKDF2_HASH,
  PBKDF2_ITERATIONS,
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
  SALT_BYTES,
} from './constants';
import { utf8Encode } from './encoding';
import { randomBytes, subtle } from './runtime';

/** Salt aleatório de 16 bytes para o PBKDF2 do PIN (guardado em `users.key_salt`). */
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
  const invalid = validatePin(pin);
  if (invalid) {
    throw new Error(invalid);
  }
  if (salt.length < SALT_BYTES) {
    throw new Error(`Salt deve ter ao menos ${SALT_BYTES} bytes`);
  }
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

/** Valida um PIN mestre. Retorna a mensagem de erro (voz da marca, minúsculas) ou `null`. */
export function validatePin(pin: string): string | null {
  const length = [...pin.normalize('NFKC')].length;
  if (length < PIN_MIN_LENGTH) {
    return `o pin precisa de pelo menos ${PIN_MIN_LENGTH} caracteres`;
  }
  if (length > PIN_MAX_LENGTH) {
    return `o pin pode ter no máximo ${PIN_MAX_LENGTH} caracteres`;
  }
  return null;
}

/** Valida PIN + confirmação (tela de criação do PIN). */
export function validatePinPair(pin: string, confirmation: string): string | null {
  const invalid = validatePin(pin);
  if (invalid) {
    return invalid;
  }
  if (pin.normalize('NFKC') !== confirmation.normalize('NFKC')) {
    return 'os pins não conferem';
  }
  return null;
}

import {
  AES_KEY_BITS,
  KDF_ALGORITHM,
  LEGACY_PBKDF2_ITERATIONS,
  PASSPHRASE_MAX_LENGTH,
  PASSPHRASE_MIN_LENGTH,
  PASSPHRASE_WORDS,
  PBKDF2_HASH,
  PBKDF2_ITERATIONS,
  PBKDF2_MAX_ITERATIONS,
  SALT_BYTES,
} from './constants';
import { utf8Encode } from './encoding';
import { randomBytes, subtle } from './runtime';
import { PASSPHRASE_WORDLIST } from './wordlist-pt';

/** Parâmetros do KDF que protegem o cofre da chave privada. Gravados junto com ele. */
export interface KdfParams {
  algorithm: typeof KDF_ALGORITHM;
  iterations: number;
}

/** Parâmetros para cofres novos. */
export const DEFAULT_KDF_PARAMS: KdfParams = {
  algorithm: KDF_ALGORITHM,
  iterations: PBKDF2_ITERATIONS,
};

const KDF_PARAMS_PATTERN = /^pbkdf2-sha256\$(\d{1,9})$/;

/** Formato gravado em `users.key_params`: `pbkdf2-sha256$600000`. */
export function serializeKdfParams(params: KdfParams): string {
  return `${params.algorithm}$${params.iterations}`;
}

/**
 * Lê `users.key_params`. `null` = cofre criado antes do versionamento (310.000 iterações).
 * Lança para algoritmo desconhecido ou iterações fora dos limites.
 */
export function parseKdfParams(value: string | null): KdfParams {
  if (value === null) {
    return { algorithm: KDF_ALGORITHM, iterations: LEGACY_PBKDF2_ITERATIONS };
  }
  const match = KDF_PARAMS_PATTERN.exec(value);
  const iterations = Number(match?.[1]);
  if (!match || iterations < LEGACY_PBKDF2_ITERATIONS || iterations > PBKDF2_MAX_ITERATIONS) {
    throw new Error(`parâmetros de KDF inválidos: ${value}`);
  }
  return { algorithm: KDF_ALGORITHM, iterations };
}

/** Salt aleatório de 16 bytes para o PBKDF2 (guardado em `users.key_salt`). */
export function generateSalt(): Uint8Array<ArrayBuffer> {
  return randomBytes(SALT_BYTES);
}

/**
 * Deriva a chave que tranca o cofre (KEK) a partir da frase-senha, via PBKDF2-HMAC-SHA256. A KEK
 * nunca sai do dispositivo e não é extraível. Não valida a força da frase: isso é feito só ao
 * **criar** (`validatePassphrase`), para que cofres antigos continuem desbloqueando.
 */
export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<CryptoKey> {
  if (passphrase.length === 0) {
    throw new Error('frase-senha vazia');
  }
  if (salt.length < SALT_BYTES) {
    throw new Error(`Salt deve ter ao menos ${SALT_BYTES} bytes`);
  }
  const baseKey = await subtle().importKey(
    'raw',
    utf8Encode(passphrase.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: PBKDF2_HASH, salt, iterations: params.iterations },
    baseKey,
    { name: 'AES-GCM', length: AES_KEY_BITS },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Frase trivial apesar do tamanho: só dígitos, ou um único caractere repetido. */
function isTrivial(value: string): boolean {
  const compact = value.replace(/\s+/g, '');
  return /^\d+$/.test(compact) || /^(.)\1*$/u.test(compact);
}

/**
 * Valida uma frase-senha **nova** (tela de criação). Retorna a mensagem de erro (voz da marca) ou
 * `null`. É a única regra que o servidor não consegue conferir: a frase nunca sai do aparelho.
 */
export function validatePassphrase(passphrase: string): string | null {
  const normalized = passphrase.normalize('NFKC');
  const length = [...normalized].length;
  if (length < PASSPHRASE_MIN_LENGTH) {
    return `a frase-senha precisa de pelo menos ${PASSPHRASE_MIN_LENGTH} caracteres`;
  }
  if (length > PASSPHRASE_MAX_LENGTH) {
    return `a frase-senha pode ter no máximo ${PASSPHRASE_MAX_LENGTH} caracteres`;
  }
  if (isTrivial(normalized)) {
    return 'frase-senha fácil demais. use palavras ou gere uma.';
  }
  return null;
}

/** Valida frase-senha + confirmação (tela de criação). */
export function validatePassphrasePair(passphrase: string, confirmation: string): string | null {
  const invalid = validatePassphrase(passphrase);
  if (invalid) {
    return invalid;
  }
  if (passphrase.normalize('NFKC') !== confirmation.normalize('NFKC')) {
    return 'as frases-senha não conferem';
  }
  return null;
}

/**
 * Frase-senha aleatória de `words` palavras em português, separadas por `-`. A lista tem 2^11
 * palavras e o índice vem dos 11 bits baixos de um número aleatório: sorteio uniforme.
 */
export function generatePassphrase(words: number = PASSPHRASE_WORDS): string {
  const bytes = randomBytes(words * 2);
  const view = new DataView(bytes.buffer);
  return Array.from({ length: words }, (_, i) => {
    const index = view.getUint16(i * 2) & 0x7ff;
    return PASSPHRASE_WORDLIST[index] ?? '';
  }).join('-');
}

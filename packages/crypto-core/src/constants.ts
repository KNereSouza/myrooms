/** Parâmetros do protocolo E2EE v1 — ver .agents/skills/e2ee-protocol/SKILL.md */
export const PROTOCOL_VERSION = 1;
/**
 * Iterações do PBKDF2-HMAC-SHA256 para cofres novos (recomendação atual da OWASP). Ficam gravadas
 * com o cofre (`users.key_params`), então podem subir no futuro sem quebrar cofres antigos.
 */
export const PBKDF2_ITERATIONS = 600_000;
/** Iterações dos cofres criados antes de os parâmetros serem gravados (`key_params` nulo). */
export const LEGACY_PBKDF2_ITERATIONS = 310_000;
/** Teto aceito pelo servidor: impede um cofre que trave o desbloqueio em outro aparelho. */
export const PBKDF2_MAX_ITERATIONS = 10_000_000;
export const KDF_ALGORITHM = 'pbkdf2-sha256';
/** Tamanho mínimo da frase-senha digitada (a gerada tem muito mais entropia). */
export const PASSPHRASE_MIN_LENGTH = 12;
export const PASSPHRASE_MAX_LENGTH = 128;
/** Palavras da frase-senha gerada: 6 × 11 bits = 66 bits de entropia. */
export const PASSPHRASE_WORDS = 6;
export const PBKDF2_HASH = 'SHA-256';
export const SALT_BYTES = 16;
/** Teto do salt aceito pelo servidor. */
export const SALT_MAX_BYTES = 64;
export const AES_KEY_BITS = 256;
export const AES_GCM_IV_BYTES = 12;
export const AES_GCM_TAG_BITS = 128;
export const ECDH_CURVE = 'P-256';
/** Tamanho da chave pública ECDH P-256 não comprimida (formato raw). */
export const ECDH_RAW_PUBLIC_KEY_BYTES = 65;
export const HKDF_INFO_ROOM_KEY = 'myrooms/v1/room-key-wrap';
/** Prefixo do `info` do HKDF da chave de chamada: `myrooms:call:v1:<roomId>:<keyVersion>`. */
export const HKDF_INFO_CALL_KEY_PREFIX = 'myrooms:call:v1';

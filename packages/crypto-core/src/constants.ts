/** Parâmetros do protocolo E2EE v1 — ver .agents/skills/e2ee-protocol/SKILL.md */
export const PROTOCOL_VERSION = 1;
export const PBKDF2_ITERATIONS = 310_000;
/** Tamanho mínimo do PIN mestre (aceita passphrase: qualquer caractere). */
export const PIN_MIN_LENGTH = 6;
export const PIN_MAX_LENGTH = 128;
export const PBKDF2_HASH = 'SHA-256';
export const SALT_BYTES = 16;
export const AES_KEY_BITS = 256;
export const AES_GCM_IV_BYTES = 12;
export const AES_GCM_TAG_BITS = 128;
export const ECDH_CURVE = 'P-256';
/** Tamanho da chave pública ECDH P-256 não comprimida (formato raw). */
export const ECDH_RAW_PUBLIC_KEY_BYTES = 65;
export const HKDF_INFO_ROOM_KEY = 'myrooms/v1/room-key-wrap';

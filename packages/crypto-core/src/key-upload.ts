import {
  AES_GCM_IV_BYTES,
  AES_GCM_TAG_BITS,
  PBKDF2_ITERATIONS,
  SALT_BYTES,
  SALT_MAX_BYTES,
} from './constants';
import { fromBase64 } from './encoding';
import { importPublicKey } from './identity';
import { parseKdfParams } from './passphrase';

/** Teto do cofre: PKCS#8 de uma P-256 tem ~140 bytes; folga para outras codificações. */
const VAULT_MAX_BYTES = 1024;
const VAULT_MIN_BYTES = AES_GCM_IV_BYTES + AES_GCM_TAG_BITS / 8 + 1;

/** O que o cliente envia ao criar o cofre (`POST /api/users/me/keys`). */
export interface KeyUploadMaterial {
  publicKey: string;
  encryptedPrivateKey: string;
  keySalt: string;
  keyParams: string;
}

function byteLength(base64: string): number | null {
  try {
    return fromBase64(base64).length;
  } catch {
    return null;
  }
}

/**
 * Confere as regras do protocolo para um cofre **novo**. Roda no servidor antes de gravar e pode
 * rodar no cliente antes de enviar — a mesma regra nos dois lados. Retorna o motivo ou `null`.
 *
 * O servidor não vê a frase-senha (zero-knowledge), então não pode conferir a força dela; confere
 * tudo o que recebe: chave pública, salt, custo do KDF e tamanho do cofre.
 */
export async function validateKeyUpload(material: KeyUploadMaterial): Promise<string | null> {
  let iterations: number;
  try {
    iterations = parseKdfParams(material.keyParams).iterations;
  } catch {
    return 'parâmetros de KDF inválidos';
  }
  if (iterations < PBKDF2_ITERATIONS) {
    return `cofres novos exigem ao menos ${PBKDF2_ITERATIONS} iterações`;
  }
  const salt = byteLength(material.keySalt);
  if (salt === null || salt < SALT_BYTES || salt > SALT_MAX_BYTES) {
    return `salt deve ter entre ${SALT_BYTES} e ${SALT_MAX_BYTES} bytes`;
  }
  const vault = byteLength(material.encryptedPrivateKey);
  if (vault === null || vault < VAULT_MIN_BYTES || vault > VAULT_MAX_BYTES) {
    return 'cofre da chave privada com tamanho inválido';
  }
  try {
    await importPublicKey(material.publicKey);
  } catch {
    return 'chave pública inválida (esperado ECDH P-256 em SPKI)';
  }
  return null;
}

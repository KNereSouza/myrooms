import { decryptBytes, encryptBytes, exportAesKey, importAesKey } from './aes-gcm';
import { AES_GCM_IV_BYTES, AES_GCM_TAG_BITS } from './constants';
import { concatBytes, fromBase64, toBase64, utf8Decode, utf8Encode } from './encoding';

/** Até 100 MiB por anexo (o AES-GCM é de uma passada: o arquivo inteiro fica na memória). */
export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;
/** Nome e tipo do arquivo: até 255 caracteres (pontos de código), conferido antes de cifrar. */
export const MAX_ATTACHMENT_NAME_CHARS = 255;
/** Os metadados cifrados (Base64) cabem em 2 KB: é o limite do `message.send` no servidor. */
export const ATTACHMENT_META_MAX_CHARS = 2048;

const TAG_BYTES = AES_GCM_TAG_BITS / 8;
const META_VERSION = 1;

/** Onde o blob vive. Entra no AAD: trocar de sala ou de objeto quebra a tag. */
export interface AttachmentBlobContext {
  roomId: string;
  attachmentKey: string;
}

/** Onde a mensagem do anexo vive. Entra no AAD dos metadados. */
export interface AttachmentMetaContext extends AttachmentBlobContext {
  keyVersion: number;
  senderId: string;
}

export interface AttachmentMeta {
  name: string;
  mime: string;
  /** Tamanho do arquivo **claro**; quem baixa confere que bate depois de decifrar. */
  size: number;
  /** FileKey AES-256 do anexo. Ao cifrar precisa ser exportável; ao abrir vem não exportável. */
  fileKey: CryptoKey;
}

const blobAad = ({ roomId, attachmentKey }: AttachmentBlobContext) =>
  utf8Encode(`myrooms:file:v1:${roomId}:${attachmentKey}`);

const metaAad = ({ roomId, keyVersion, senderId, attachmentKey }: AttachmentMetaContext) =>
  utf8Encode(`myrooms:att-meta:v1:${roomId}:${keyVersion}:${senderId}:${attachmentKey}`);

/** `iv ‖ AES-GCM(chave, dados)` com o AAD dado. */
async function seal(
  key: CryptoKey,
  plain: Uint8Array<ArrayBuffer>,
  aad: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const { iv, ciphertext } = await encryptBytes(key, plain, aad);
  return concatBytes(iv, ciphertext);
}

/** Inverso de `seal`. Lança se for curto demais, se a tag não conferir ou se o AAD mudou. */
async function open(
  key: CryptoKey,
  sealed: Uint8Array<ArrayBuffer>,
  aad: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  if (sealed.length < AES_GCM_IV_BYTES + TAG_BYTES) {
    throw new Error('Dado cifrado curto demais');
  }
  return await decryptBytes(
    key,
    sealed.slice(0, AES_GCM_IV_BYTES),
    sealed.slice(AES_GCM_IV_BYTES),
    aad,
  );
}

/**
 * Cifra o arquivo com a FileKey: `iv(12) ‖ ct`, IV novo a cada chamada. Acima de 100 MiB, erro
 * antes de cifrar.
 */
export async function encryptAttachment(
  fileKey: CryptoKey,
  context: AttachmentBlobContext,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    throw new Error(`Arquivo grande demais: no máximo ${MAX_ATTACHMENT_BYTES} bytes`);
  }
  return await seal(fileKey, bytes, blobAad(context));
}

/**
 * Inverso de `encryptAttachment`. Lança se a chave, a sala, a chave do objeto ou os bytes não
 * conferem (adulterado ou truncado): nunca devolve bytes parciais.
 */
export async function decryptAttachment(
  fileKey: CryptoKey,
  context: AttachmentBlobContext,
  blob: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  return await open(fileKey, blob, blobAad(context));
}

const isText = (value: unknown, min: number): value is string =>
  typeof value === 'string' &&
  [...value].length >= min &&
  [...value].length <= MAX_ATTACHMENT_NAME_CHARS;

const isSize = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= MAX_ATTACHMENT_BYTES;

/** Nome (1 a 255), tipo (até 255) e tamanho (0 a 100 MiB): a mesma régua ao cifrar e ao abrir. */
function assertFields(name: unknown, mime: unknown, size: unknown): void {
  if (!isText(name, 1)) {
    throw new Error(`Nome do arquivo inválido: de 1 a ${MAX_ATTACHMENT_NAME_CHARS} caracteres`);
  }
  if (!isText(mime, 0)) {
    throw new Error(`Tipo do arquivo inválido: até ${MAX_ATTACHMENT_NAME_CHARS} caracteres`);
  }
  if (!isSize(size)) {
    throw new Error('Tamanho do arquivo inválido');
  }
}

/**
 * Cifra os metadados do anexo com a RoomKey da versão: `{ v, name, mime, size, fileKey }` em JSON,
 * AAD de roteamento, Base64 de `iv ‖ ct`. É o `attachmentMetaEncrypted` da mensagem.
 */
export async function encryptAttachmentMeta(
  roomKey: CryptoKey,
  context: AttachmentMetaContext,
  meta: AttachmentMeta,
): Promise<string> {
  assertFields(meta.name, meta.mime, meta.size);
  const rawKey = await exportAesKey(meta.fileKey);
  let body: string;
  try {
    body = JSON.stringify({
      v: META_VERSION,
      name: meta.name,
      mime: meta.mime,
      size: meta.size,
      fileKey: toBase64(rawKey),
    });
  } finally {
    rawKey.fill(0);
  }
  const encoded = toBase64(await seal(roomKey, utf8Encode(body), metaAad(context)));
  if (encoded.length > ATTACHMENT_META_MAX_CHARS) {
    throw new Error(`Metadados do anexo grandes demais: no máximo ${ATTACHMENT_META_MAX_CHARS}`);
  }
  return encoded;
}

/**
 * Inverso de `encryptAttachmentMeta`. Lança se a chave ou o contexto (sala, versão, remetente,
 * objeto) não conferem, ou se o corpo não tem a forma certa: nunca devolve dados parciais. A
 * FileKey volta **não exportável**.
 */
export async function decryptAttachmentMeta(
  roomKey: CryptoKey,
  context: AttachmentMetaContext,
  encoded: string,
): Promise<AttachmentMeta> {
  const plain = await open(roomKey, fromBase64(encoded), metaAad(context));
  const body: unknown = JSON.parse(utf8Decode(plain));
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new Error('Metadados do anexo inválidos');
  }
  const { v, name, mime, size, fileKey } = body as Record<string, unknown>;
  if (v !== META_VERSION || typeof fileKey !== 'string') {
    throw new Error('Metadados do anexo inválidos: versão ou chave ausente');
  }
  assertFields(name, mime, size);
  const rawKey = fromBase64(fileKey);
  try {
    return {
      name: name as string,
      mime: mime as string,
      size: size as number,
      fileKey: await importAesKey(rawKey),
    };
  } finally {
    rawKey.fill(0);
  }
}

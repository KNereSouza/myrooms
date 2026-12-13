import { decryptAttachment, encryptAttachment, generateAesKey } from '@myrooms/crypto-core';
import {
  ATTACHMENT_BLOB_OVERHEAD_BYTES,
  MAX_ATTACHMENT_BYTES,
  type PresignedUrl,
  type PresignInput,
} from '@myrooms/shared-types';
import type { ApiResult } from '../api/api-result';
import { storageErrorMessage } from './room-errors';

/**
 * O que o chat usa do armazenamento de anexos: pedir a URL assinada e trafegar o blob **direto**
 * com o bucket (o servidor nunca vê os bytes). Injetado para testar sem rede.
 */
export interface StorageApi {
  presign(input: PresignInput): Promise<ApiResult<PresignedUrl | null>>;
  /** `PUT` do blob cifrado, com os cabeçalhos que a URL exige. `true` se o bucket aceitou. */
  put(target: PresignedUrl, blob: Uint8Array<ArrayBuffer>): Promise<boolean>;
  /** `GET` do blob. `status` nulo = sem rede. */
  get(url: string): Promise<{ status: number | null; bytes: Uint8Array<ArrayBuffer> | null }>;
}

export const FILE_TOO_BIG = 'arquivo grande demais (máx. 100 MB).';
const UPLOAD_FAILED = 'não foi possível enviar o arquivo. tente de novo.';
const DOWNLOAD_FAILED = 'não foi possível baixar. tente de novo.';
const CORRUPT = 'arquivo corrompido.';
const FALLBACK_NAME = 'arquivo';
const MAX_NAME_CHARS = 120;
const MAX_EXT_CHARS = 20;
const UNITS = ['B', 'KB', 'MB', 'GB'];

/** Controles C0/C1 e os que mexem na direção do texto ou são invisíveis (disfarçam extensões). */
function isUnsafeChar(char: string): boolean {
  const code = char.charCodeAt(0);
  return (
    code < 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    (code >= 0x200b && code <= 0x200f) ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069) ||
    code === 0xfeff
  );
}

const RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const trimEdges = (name: string) =>
  name
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '');

/** Corta em `MAX_NAME_CHARS` caracteres, mantendo uma extensão curta (`.pdf`). */
function truncateName(name: string): string {
  const chars = [...name];
  if (chars.length <= MAX_NAME_CHARS) {
    return name;
  }
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 && [...name.slice(dot)].length <= MAX_EXT_CHARS ? name.slice(dot) : '';
  const base = [...name.slice(0, ext ? dot : name.length)].slice(
    0,
    MAX_NAME_CHARS - [...ext].length,
  );
  return base.join('') + ext;
}

/**
 * Nome vindo de uma mensagem, pronto para virar arquivo no disco: sem separadores, `..`, controles,
 * caracteres reservados do Windows nem nome reservado; até 120 caracteres; vazio vira `arquivo`.
 */
export function safeFileName(name: string): string {
  const cleaned = [...name]
    .map((c) => (isUnsafeChar(c) || /[/\\<>:"|?*]/.test(c) ? '_' : c))
    .join('')
    .replace(/\.{2,}/g, '.');
  let out = trimEdges(cleaned);
  if (RESERVED_NAME.test(out)) {
    out = `_${out}`;
  }
  return trimEdges(truncateName(out)) || FALLBACK_NAME;
}

/** "2,3 MB": tamanho legível (base 1024), com vírgula e sem casa decimal zerada. */
export function formatFileSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  if (unit === 0) {
    return `${bytes} B`;
  }
  return `${value.toFixed(1).replace('.', ',').replace(/,0$/, '')} ${UNITS[unit]}`;
}

export interface UploadedAttachment {
  fileKey: CryptoKey;
  attachmentKey: string;
}

export type UploadResult = { ok: true; upload: UploadedAttachment } | { ok: false; error: string };

/**
 * Envia o arquivo: pede a URL (o tamanho é o do blob, 28 bytes a mais), cifra com uma FileKey nova
 * usando a chave de objeto emitida e faz o `PUT`. Arquivo acima do máximo é recusado antes de
 * cifrar ou ir à rede.
 */
export async function uploadAttachment(
  storage: StorageApi,
  roomId: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<UploadResult> {
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: FILE_TOO_BIG };
  }
  const signed = await storage.presign({
    op: 'put',
    roomId,
    size: bytes.length + ATTACHMENT_BLOB_OVERHEAD_BYTES,
  });
  if (!signed.ok || !signed.data) {
    return {
      ok: false,
      error: storageErrorMessage(signed.ok ? { status: null } : signed, 'upload'),
    };
  }
  const fileKey = await generateAesKey();
  const attachmentKey = signed.data.key;
  const blob = await encryptAttachment(fileKey, { roomId, attachmentKey }, bytes);
  if (!(await storage.put(signed.data, blob))) {
    return { ok: false, error: UPLOAD_FAILED };
  }
  return { ok: true, upload: { fileKey, attachmentKey } };
}

/** O que se sabe de um anexo recebido (vindo dos metadados já decifrados). */
export interface AttachmentRef {
  roomId: string;
  attachmentKey: string;
  fileKey: CryptoKey;
  name: string;
  mime: string;
  size: number;
}

export interface DownloadedFile {
  /** Já saneado por `safeFileName`: pode ir direto para o disco. */
  name: string;
  mime: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export type DownloadResult = { ok: true; file: DownloadedFile } | { ok: false; error: string };

/** Pede a URL e baixa o blob; uma URL expirada (`403` do bucket) é pedida de novo, uma vez. */
async function fetchBlob(
  storage: StorageApi,
  roomId: string,
  key: string,
): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; error: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const signed = await storage.presign({ op: 'get', roomId, key });
    if (!signed.ok || !signed.data) {
      return {
        ok: false,
        error: storageErrorMessage(signed.ok ? { status: null } : signed, 'download'),
      };
    }
    const res = await storage.get(signed.data.url);
    if (res.status === 403 && attempt === 0) {
      continue;
    }
    if (res.status === 200 && res.bytes) {
      return { ok: true, bytes: res.bytes };
    }
    break;
  }
  return { ok: false, error: DOWNLOAD_FAILED };
}

/**
 * Baixa e decifra o anexo. Blob adulterado, truncado ou de outro objeto, ou tamanho que não
 * confere com os metadados, é "arquivo corrompido": nunca devolve bytes parciais.
 */
export async function downloadAttachment(
  storage: StorageApi,
  ref: AttachmentRef,
): Promise<DownloadResult> {
  const blob = await fetchBlob(storage, ref.roomId, ref.attachmentKey);
  if (!blob.ok) {
    return blob;
  }
  try {
    const bytes = await decryptAttachment(
      ref.fileKey,
      { roomId: ref.roomId, attachmentKey: ref.attachmentKey },
      blob.bytes,
    );
    if (bytes.length !== ref.size) {
      return { ok: false, error: CORRUPT };
    }
    return { ok: true, file: { name: safeFileName(ref.name), mime: ref.mime, bytes } };
  } catch {
    return { ok: false, error: CORRUPT };
  }
}

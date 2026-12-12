import {
  type DownloadedFile,
  FILE_TOO_BIG,
  type OutgoingFile,
  safeFileName,
} from '@myrooms/client-core';
import { MAX_ATTACHMENT_BYTES } from '@myrooms/shared-types';

/** O arquivo escolhido no seletor do sistema: já copiado para o cache do app (`uri`). */
export interface PickedFile {
  name: string;
  /** Pode vir vazio: o sistema nem sempre sabe. */
  mime: string;
  size: number;
  uri: string;
}

/** O que precisa do aparelho (seletor, disco e folha de compartilhar); os testes trocam por falsos. */
export interface FilePorts {
  /** `null` se a pessoa cancelou. */
  pick(): Promise<PickedFile | null>;
  read(uri: string): Promise<Uint8Array<ArrayBuffer>>;
  /** Grava no cache do app e devolve o `uri`. */
  write(name: string, bytes: Uint8Array): Promise<string>;
  share(uri: string, mime: string): Promise<void>;
  remove(uri: string): Promise<void>;
}

/** Apagar é melhor-esforço: falhar aqui nunca muda o resultado do que a pessoa pediu. */
async function discard(ports: FilePorts, uri: string): Promise<void> {
  try {
    await ports.remove(uri);
  } catch {
    // o cache do sistema é limpo de qualquer jeito
  }
}

/**
 * Abre o seletor e confere o tamanho **antes de ler** o arquivo (a cópia do cache de um arquivo
 * grande demais é apagada na hora). Nunca lança; cancelar não é erro.
 */
export async function chooseFile(
  ports: FilePorts,
): Promise<{ file: PickedFile | null; error: string | null }> {
  let file: PickedFile | null;
  try {
    file = await ports.pick();
  } catch {
    return { file: null, error: 'não deu para abrir o arquivo.' };
  }
  if (!file) {
    return { file: null, error: null };
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    await discard(ports, file.uri);
    return { file: null, error: FILE_TOO_BIG };
  }
  return { file, error: null };
}

/** Lê os bytes do arquivo escolhido para enviar e apaga a cópia do cache (de qualquer jeito). */
export async function loadOutgoing(
  ports: FilePorts,
  file: PickedFile,
): Promise<OutgoingFile | null> {
  try {
    return {
      name: file.name,
      mime: file.mime || 'application/octet-stream',
      bytes: await ports.read(file.uri),
    };
  } catch {
    return null;
  } finally {
    await discard(ports, file.uri);
  }
}

/**
 * Entrega um anexo baixado: grava no cache, abre a folha de compartilhar (Salvar em Arquivos, abrir
 * em outro app...) e **apaga** o arquivo em claro ao terminar, mesmo se a folha falhar.
 */
export async function shareDownload(
  ports: FilePorts,
  file: DownloadedFile,
): Promise<'shared' | 'failed'> {
  let uri: string;
  try {
    uri = await ports.write(safeFileName(file.name), file.bytes);
  } catch {
    return 'failed';
  }
  try {
    await ports.share(uri, file.mime);
    return 'shared';
  } catch {
    return 'failed';
  } finally {
    await discard(ports, uri);
  }
}

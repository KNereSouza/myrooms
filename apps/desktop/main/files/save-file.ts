import { join } from 'node:path';
import { safeFileName } from '@myrooms/client-core';
import type { SaveResult } from '../bridge-types';

export interface SaveDeps {
  /** Pasta de Downloads: onde o diálogo abre (a pessoa escolhe onde gravar de verdade). */
  downloadsDir: string;
  showSaveDialog(options: {
    defaultPath: string;
  }): Promise<{ canceled: boolean; filePath?: string | undefined }>;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
}

/**
 * Salva um anexo baixado: abre o diálogo "salvar como" do sistema (nome saneado, em Downloads) e
 * grava **só** onde a pessoa escolher. Nunca lança; a entrada vem do renderer, então é conferida.
 */
export async function saveFile(deps: SaveDeps, file: unknown): Promise<SaveResult> {
  const { name, bytes } = (file ?? {}) as { name?: unknown; bytes?: unknown };
  if (typeof name !== 'string' || !(bytes instanceof Uint8Array)) {
    return 'failed';
  }
  const chosen = await deps.showSaveDialog({
    defaultPath: join(deps.downloadsDir, safeFileName(name)),
  });
  if (chosen.canceled || !chosen.filePath) {
    return 'canceled';
  }
  try {
    await deps.writeFile(chosen.filePath, bytes);
    return 'saved';
  } catch {
    return 'failed';
  }
}

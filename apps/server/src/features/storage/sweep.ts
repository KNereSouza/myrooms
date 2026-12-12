import type { StorageService, StoredObject } from './storage-service';

/** Menor prazo aceito: um envio pode demorar até 1 h depois de a chave ser emitida. */
export const MIN_ORPHAN_HOURS = 2;
const HOUR_MS = 3_600_000;
const SWEEP_BATCH = 500;

export interface SweepDeps {
  storage: Pick<StorageService, 'listObjects' | 'deleteObjects'>;
  /** Dentre as chaves, as que alguma mensagem usa (a regra vive em `messages`). */
  referenced: (keys: string[]) => Promise<string[]>;
}

export interface SweepOptions {
  /** Só objetos mais velhos que isso são candidatos. */
  olderThanHours: number;
  /** Só lista: não apaga nada. */
  dryRun: boolean;
  /** Relógio injetável (testes): o S3 não deixa fixar a data de um objeto. */
  now?: number | undefined;
  batchSize?: number | undefined;
  /** Chamado para cada órfão encontrado (o script imprime em `--dry-run`). */
  onOrphan?: ((object: StoredObject) => void) | undefined;
}

export interface SweepResult {
  scanned: number;
  orphans: number;
  deleted: number;
  /** Tamanho somado dos órfãos. */
  bytes: number;
}

/**
 * Limpeza de órfãos (spec `anexos.md`, itens 24 a 26): objetos em `rooms/` mais velhos que o prazo
 * e que nenhuma mensagem usa (upload que não virou mensagem, sala excluída com o bucket fora do ar).
 * Nunca apaga objeto usado ou mais novo que o prazo. Percorre em lotes, sem juntar tudo na memória.
 */
export async function sweepOrphans(deps: SweepDeps, options: SweepOptions): Promise<SweepResult> {
  const cutoff = (options.now ?? Date.now()) - options.olderThanHours * HOUR_MS;
  const batchSize = options.batchSize ?? SWEEP_BATCH;
  const result: SweepResult = { scanned: 0, orphans: 0, deleted: 0, bytes: 0 };
  let batch: StoredObject[] = [];

  const flush = async () => {
    const used = new Set(await deps.referenced(batch.map((o) => o.key)));
    const orphans = batch.filter((o) => !used.has(o.key));
    batch = [];
    for (const orphan of orphans) {
      options.onOrphan?.(orphan);
      result.orphans++;
      result.bytes += orphan.size;
    }
    if (!options.dryRun && orphans.length > 0) {
      result.deleted += (await deps.storage.deleteObjects(orphans.map((o) => o.key))).deleted;
    }
  };

  for await (const object of deps.storage.listObjects('rooms/')) {
    result.scanned++;
    if (object.lastModified.getTime() < cutoff) {
      batch.push(object);
    }
    if (batch.length >= batchSize) {
      await flush();
    }
  }
  if (batch.length > 0) {
    await flush();
  }
  return result;
}

/** O valor de `--hours`: inteiro e de pelo menos `MIN_ORPHAN_HOURS`. */
function parseHours(raw: string | undefined): number {
  const hours = Number(raw);
  if (raw === undefined || raw === '' || !Number.isInteger(hours)) {
    throw new Error('--hours precisa de um número inteiro');
  }
  if (hours < MIN_ORPHAN_HOURS) {
    throw new Error(`--hours precisa ser pelo menos ${MIN_ORPHAN_HOURS}`);
  }
  return hours;
}

/** Argumentos do `storage:sweep`: `--dry-run` e `--hours <n>` (ou `--hours=<n>`). */
export function parseSweepArgs(
  argv: string[],
  defaultHours: number,
): { dryRun: boolean; olderThanHours: number } {
  let dryRun = false;
  let olderThanHours = defaultHours;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--hours') {
      olderThanHours = parseHours(argv[++i]);
    } else if (arg.startsWith('--hours=')) {
      olderThanHours = parseHours(arg.slice('--hours='.length));
    } else {
      throw new Error(`argumento desconhecido: ${arg}`);
    }
  }
  return { dryRun, olderThanHours };
}

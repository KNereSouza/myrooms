import { drizzleMessagesStore } from '../features/messages/index';
import { createStorageService, parseSweepArgs, sweepOrphans } from '../features/storage/index';
import { createDb } from '../shared/db/index';
import { loadEnv } from '../shared/env';

/**
 * `pnpm --filter @myrooms/server storage:sweep [--dry-run] [--hours <n>]`
 * Apaga do bucket os anexos órfãos (sem mensagem, mais velhos que o prazo). Em produção, agende
 * (cron) ou use uma lifecycle rule do provedor. Ver ADR 012.
 */
const env = loadEnv();
const { dryRun, olderThanHours } = parseSweepArgs(
  process.argv.slice(2),
  env.ATTACHMENT_ORPHAN_HOURS,
);
const { db, pool } = createDb(env.DATABASE_URL);
const storage = createStorageService({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  bucket: env.S3_BUCKET_NAME,
  accessKeyId: env.S3_ACCESS_KEY_ID,
  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  expiresInSeconds: env.S3_PRESIGN_EXPIRES_SECONDS,
});
const out = (line: string) => process.stdout.write(`${line}\n`);

try {
  const result = await sweepOrphans(
    { storage, referenced: (keys) => drizzleMessagesStore(db).usedAttachmentKeys(keys) },
    {
      olderThanHours,
      dryRun,
      onOrphan: (o) =>
        dryRun && out(`órfão: ${o.key} (${o.size} bytes, ${o.lastModified.toISOString()})`),
    },
  );
  out(
    `${dryRun ? '[dry-run] ' : ''}${result.scanned} objetos vistos; ${result.orphans} órfãos ` +
      `(${result.bytes} bytes); ${result.deleted} apagados`,
  );
} finally {
  await pool.end();
}

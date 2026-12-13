import { randomUUID } from 'node:crypto';
import { CreateBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { inject } from 'vitest';
import { createStorageService } from '../../src/features/storage/index';
import { S3_TEST } from './global-setup';

/**
 * S3 **real** (SeaweedFS no testcontainers) com um bucket só para o arquivo de teste. Devolve o
 * serviço sob teste e um cliente cru para montar e conferir o estado do bucket por fora dele.
 */
export async function startTestStorage(options: { expiresInSeconds?: number } = {}) {
  const endpoint = inject('s3Url');
  const bucket = `t-${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const client = new S3Client({
    endpoint,
    region: S3_TEST.region,
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: S3_TEST.accessKeyId, secretAccessKey: S3_TEST.secretAccessKey },
  });
  await client.send(new CreateBucketCommand({ Bucket: bucket }));

  const storage = createStorageService({
    endpoint,
    region: S3_TEST.region,
    bucket,
    accessKeyId: S3_TEST.accessKeyId,
    secretAccessKey: S3_TEST.secretAccessKey,
    forcePathStyle: true,
    expiresInSeconds: options.expiresInSeconds ?? 300,
  });

  /** Grava um objeto direto no bucket (sem passar pelo serviço). */
  const put = (key: string, body: Uint8Array | string = 'x') =>
    client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body }));

  return { storage, client, bucket, endpoint, put };
}

/** Variáveis de ambiente que apontam o app de teste para o bucket deste `TestStorage`. */
export const s3Env = (s: { endpoint: string; bucket: string }): Record<string, string> => ({
  S3_ENDPOINT: s.endpoint,
  S3_BUCKET_NAME: s.bucket,
  S3_REGION: S3_TEST.region,
  S3_ACCESS_KEY_ID: S3_TEST.accessKeyId,
  S3_SECRET_ACCESS_KEY: S3_TEST.secretAccessKey,
  S3_FORCE_PATH_STYLE: 'true',
});

export type TestStorage = Awaited<ReturnType<typeof startTestStorage>>;

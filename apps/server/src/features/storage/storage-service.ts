import { randomUUID } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PresignedUrl } from '@myrooms/shared-types';

/** Tipo opaco: o bucket nunca sabe o que é o arquivo. */
const OCTET_STREAM = 'application/octet-stream';

export interface StorageConfig {
  endpoint?: string | undefined;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  expiresInSeconds: number;
}

/**
 * Storage agnóstico S3 (SeaweedFS, Cloudflare R2, AWS S3).
 * O servidor NUNCA trafega bytes de arquivos: só emite Presigned URLs.
 * Os blobs já chegam cifrados (AES-256-GCM) do cliente.
 */
export function createStorageService(config: StorageConfig) {
  const client = new S3Client({
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    // O SDK v3 assina por padrão um x-amz-checksum-crc32 do corpo VAZIO nas Presigned URLs,
    // o que faz todo upload real falhar (checksum mismatch). Só calcular quando exigido.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
  });

  const expiresAt = () => new Date(Date.now() + config.expiresInSeconds * 1000).toISOString();

  return {
    /** Chave opaca: não vaza nome de arquivo nem tipo (metadados vão cifrados na mensagem). */
    buildObjectKey(roomId: string): string {
      return `rooms/${roomId}/${randomUUID()}`;
    },

    async presignPut(key: string, size: number): Promise<PresignedUrl> {
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentLength: size,
        ContentType: OCTET_STREAM,
      });
      const url = await getSignedUrl(client, command, { expiresIn: config.expiresInSeconds });
      return { url, key, expiresAt: expiresAt(), headers: { 'content-type': OCTET_STREAM } };
    },

    async presignGet(key: string): Promise<PresignedUrl> {
      const command = new GetObjectCommand({ Bucket: config.bucket, Key: key });
      const url = await getSignedUrl(client, command, { expiresIn: config.expiresInSeconds });
      return { url, key, expiresAt: expiresAt(), headers: {} };
    },
  };
}

export type StorageService = ReturnType<typeof createStorageService>;

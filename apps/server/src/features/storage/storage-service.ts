import { randomUUID } from 'node:crypto';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PresignedUrl } from '@myrooms/shared-types';

/** Tipo opaco: o bucket nunca sabe o que é o arquivo. */
const OCTET_STREAM = 'application/octet-stream';

/** Um objeto no bucket (só metadados: o servidor nunca lê o conteúdo). */
export interface StoredObject {
  key: string;
  size: number;
  lastModified: Date;
}

/** O item cru da listagem do S3, com os campos que a gente usa (sempre preenchidos). */
export const toStored = (o: {
  Key?: string | undefined;
  Size?: number | undefined;
  LastModified?: Date | undefined;
}): StoredObject => ({
  key: o.Key ?? '',
  size: o.Size ?? 0,
  lastModified: o.LastModified ?? new Date(0),
});

/** Quantos objetos o lote apagou: lança se o S3 devolveu erro em algum (nunca falha em silêncio). */
export const deletedCount = (
  result: { Deleted?: unknown[] | undefined; Errors?: unknown[] | undefined },
  sent: number,
): number => {
  if (result.Errors?.length) {
    throw new Error(`falha ao apagar ${result.Errors.length} objeto(s) do bucket`);
  }
  return result.Deleted?.length ?? sent;
};

/** Limite do S3 por chamada de `DeleteObjects` (e de `ListObjectsV2`). */
const S3_PAGE = 1000;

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
      // `content-type` assinado: o bucket recusa o PUT que não mande o tipo opaco (e o tamanho já
      // vai assinado em `content-length`).
      const url = await getSignedUrl(client, command, {
        expiresIn: config.expiresInSeconds,
        signableHeaders: new Set(['content-type']),
      });
      return { url, key, expiresAt: expiresAt(), headers: { 'content-type': OCTET_STREAM } };
    },

    async presignGet(key: string): Promise<PresignedUrl> {
      const command = new GetObjectCommand({ Bucket: config.bucket, Key: key });
      const url = await getSignedUrl(client, command, { expiresIn: config.expiresInSeconds });
      return { url, key, expiresAt: expiresAt(), headers: {} };
    },

    /** Tamanho e data do objeto, ou `null` se ele não existe. */
    async headObject(key: string): Promise<Pick<StoredObject, 'size' | 'lastModified'> | null> {
      try {
        const head = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
        const { size, lastModified } = toStored({
          Size: head.ContentLength,
          LastModified: head.LastModified,
        });
        return { size, lastModified };
      } catch (error) {
        if (error instanceof NotFound) {
          return null;
        }
        throw error;
      }
    },

    /** Percorre todas as páginas dos objetos sob o prefixo, sem juntar tudo na memória. */
    async *listObjects(
      prefix: string,
      options: { pageSize?: number } = {},
    ): AsyncGenerator<StoredObject> {
      let token: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: config.bucket,
            Prefix: prefix,
            MaxKeys: options.pageSize ?? S3_PAGE,
            ...(token ? { ContinuationToken: token } : {}),
          }),
        );
        for (const object of page.Contents ?? []) {
          yield toStored(object);
        }
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
    },

    /** Apaga as chaves em lotes. Chave que já não existe não é erro; falha de verdade lança. */
    async deleteObjects(
      keys: string[],
      options: { batchSize?: number } = {},
    ): Promise<{ deleted: number }> {
      const size = options.batchSize ?? S3_PAGE;
      let deleted = 0;
      for (let i = 0; i < keys.length; i += size) {
        const batch = keys.slice(i, i + size);
        const result = await client.send(
          new DeleteObjectsCommand({
            Bucket: config.bucket,
            Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: false },
          }),
        );
        deleted += deletedCount(result, batch.length);
      }
      return { deleted };
    },

    /** Apaga tudo sob o prefixo (ex.: `rooms/<id>/`). Devolve quantos objetos saíram. */
    async deletePrefix(prefix: string): Promise<number> {
      const keys: string[] = [];
      for await (const object of this.listObjects(prefix)) {
        keys.push(object.key);
      }
      return (await this.deleteObjects(keys)).deleted;
    },
  };
}

export type StorageService = ReturnType<typeof createStorageService>;

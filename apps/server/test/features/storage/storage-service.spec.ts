import { describe, expect, it } from 'vitest';
import {
  createStorageService,
  deletedCount,
  toStored,
} from '../../../src/features/storage/storage-service';

const storage = createStorageService({
  endpoint: 'http://localhost:8333',
  region: 'us-east-1',
  bucket: 'test-bucket',
  accessKeyId: 'test',
  secretAccessKey: 'test-secret',
  forcePathStyle: true,
  expiresInSeconds: 300,
});

describe('storage-service', () => {
  it('gera chaves opacas por sala', () => {
    const key = storage.buildObjectKey('room-1');
    expect(key).toMatch(/^rooms\/room-1\/[0-9a-f-]{36}$/);
  });

  it('assina PUT e GET path-style para o bucket configurado', async () => {
    const put = await storage.presignPut('rooms/r/k', 1024);
    const get = await storage.presignGet('rooms/r/k');
    expect(put.url).toContain('http://localhost:8333/test-bucket/rooms/r/k');
    expect(put.url).toContain('X-Amz-Signature=');
    expect(get.url).toContain('X-Amz-Expires=300');
    // Regressão: checksum pré-calculado do corpo vazio quebra uploads reais.
    expect(put.url.toLowerCase()).not.toContain('x-amz-checksum');
  });

  it('o PUT manda o tipo opaco; o GET não precisa de cabeçalho', async () => {
    const put = await storage.presignPut('rooms/r/k', 1024);
    const get = await storage.presignGet('rooms/r/k');

    expect(put.headers).toEqual({ 'content-type': 'application/octet-stream' });
    expect(get.headers).toEqual({});
  });
});

describe('toStored', () => {
  it('copia chave, tamanho e data do item do S3', () => {
    const at = new Date('2026-01-02T03:04:05Z');

    expect(toStored({ Key: 'rooms/a/b', Size: 12, LastModified: at })).toEqual({
      key: 'rooms/a/b',
      size: 12,
      lastModified: at,
    });
  });

  it('campos que faltam viram vazio, zero e a data zero (nunca undefined)', () => {
    expect(toStored({})).toEqual({ key: '', size: 0, lastModified: new Date(0) });
  });
});

describe('deletedCount', () => {
  it('conta os apagados que o S3 confirma', () => {
    expect(deletedCount({ Deleted: [{}, {}, {}] }, 5)).toBe(3);
  });

  it('sem lista de apagados, vale o tamanho do lote enviado', () => {
    expect(deletedCount({}, 5)).toBe(5);
  });

  it('qualquer erro do S3 no lote lança, com a contagem', () => {
    expect(() => deletedCount({ Errors: [{}, {}] }, 5)).toThrow('2 objeto(s)');
  });
});

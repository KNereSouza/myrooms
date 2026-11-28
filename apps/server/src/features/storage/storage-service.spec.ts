import { describe, expect, it } from 'vitest';
import { createStorageService } from './storage-service';

const storage = createStorageService({
  endpoint: 'http://localhost:9000',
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
    expect(put.url).toContain('http://localhost:9000/test-bucket/rooms/r/k');
    expect(put.url).toContain('X-Amz-Signature=');
    expect(get.url).toContain('X-Amz-Expires=300');
  });
});

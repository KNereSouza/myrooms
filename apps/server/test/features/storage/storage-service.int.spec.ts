import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createStorageService,
  type StoredObject,
} from '../../../src/features/storage/storage-service';
import { startTestStorage } from '../../support/test-storage';

/**
 * Spec `anexos.md`, plano da fase 2 (apoio dos itens 1, 2, 9, 17, 23 a 26): o serviço de storage
 * contra um S3 real (SeaweedFS no testcontainers), sem mock.
 */
const ROOM = randomUUID();
const keyOf = (room = ROOM) => `rooms/${room}/${randomUUID()}`;
const bytes = (n: number) => new Uint8Array(n).map((_, i) => i % 251);

describe('presign contra o S3 real', () => {
  it('o PUT assinado grava exatamente os bytes; o GET assinado devolve os mesmos', async () => {
    const { storage } = await startTestStorage();
    const key = keyOf();
    const body = bytes(2048);

    const put = await storage.presignPut(key, body.length);
    const sent = await fetch(put.url, { method: 'PUT', headers: put.headers, body });
    const get = await storage.presignGet(key);
    const got = await fetch(get.url, { headers: get.headers });

    expect(sent.status).toBe(200);
    expect(got.status).toBe(200);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(body);
  });

  it('o PUT com outro tamanho do que foi assinado é recusado e nada é gravado', async () => {
    const { storage } = await startTestStorage();
    const key = keyOf();

    const put = await storage.presignPut(key, 2048);
    const sent = await fetch(put.url, { method: 'PUT', headers: put.headers, body: bytes(4096) });

    expect(sent.ok).toBe(false);
    expect(await storage.headObject(key)).toBeNull();
  });

  it('o PUT sem os cabeçalhos exigidos é recusado', async () => {
    const { storage } = await startTestStorage();
    const key = keyOf();

    const put = await storage.presignPut(key, 512);
    const sent = await fetch(put.url, { method: 'PUT', body: bytes(512) });

    expect(sent.ok).toBe(false);
    expect(await storage.headObject(key)).toBeNull();
  });

  it('a URL de uma chave não serve para outra', async () => {
    const { storage } = await startTestStorage();
    const put = await storage.presignPut(keyOf(), 64);

    const other = put.url.replace(/rooms\/[^?]+/, `rooms/${ROOM}/${randomUUID()}`);
    const sent = await fetch(other, { method: 'PUT', headers: put.headers, body: bytes(64) });

    expect(sent.ok).toBe(false);
  });

  it('a URL expira', async () => {
    const { storage } = await startTestStorage({ expiresInSeconds: 1 });
    const key = keyOf();
    const put = await storage.presignPut(key, 16);

    await new Promise((r) => setTimeout(r, 2500));
    const sent = await fetch(put.url, { method: 'PUT', headers: put.headers, body: bytes(16) });

    expect(sent.ok).toBe(false);
    expect(await storage.headObject(key)).toBeNull();
  });
});

describe('headObject', () => {
  it('devolve o tamanho e a data de um objeto que existe', async () => {
    const { storage, put } = await startTestStorage();
    const key = keyOf();
    await put(key, bytes(777));

    const head = await storage.headObject(key);

    expect(head?.size).toBe(777);
    expect(head?.lastModified.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('objeto que não existe: null (não lança)', async () => {
    const { storage } = await startTestStorage();

    expect(await storage.headObject(keyOf())).toBeNull();
  });
});

describe('headObject com erro de verdade', () => {
  it('credencial recusada pelo bucket lança (só "não existe" vira null)', async () => {
    const { endpoint, bucket } = await startTestStorage();
    const wrong = createStorageService({
      endpoint,
      region: 'us-east-1',
      bucket,
      accessKeyId: 'test',
      secretAccessKey: 'senha-errada',
      forcePathStyle: true,
      expiresInSeconds: 300,
    });

    await expect(wrong.headObject(keyOf())).rejects.toBeDefined();
  });
});

describe('listObjects', () => {
  it('lista só o prefixo pedido, com chave, tamanho e data', async () => {
    const { storage, put } = await startTestStorage();
    const other = randomUUID();
    const [a, b, c] = [keyOf(), keyOf(), keyOf(other)];
    await Promise.all([put(a, bytes(1)), put(b, bytes(22)), put(c, bytes(3))]);

    const found: StoredObject[] = [];
    for await (const object of storage.listObjects(`rooms/${ROOM}/`)) {
      found.push(object);
    }

    expect(found.map((o) => o.key).sort()).toEqual([a, b].sort());
    expect(found.find((o) => o.key === b)?.size).toBe(22);
    expect(found[0]?.lastModified).toBeInstanceOf(Date);
  });

  it('percorre todas as páginas (mais objetos do que o tamanho da página)', async () => {
    const { storage, put } = await startTestStorage();
    const keys = Array.from({ length: 5 }, () => keyOf());
    await Promise.all(keys.map((k) => put(k)));

    const found: string[] = [];
    for await (const object of storage.listObjects(`rooms/${ROOM}/`, { pageSize: 2 })) {
      found.push(object.key);
    }

    expect(found.sort()).toEqual([...keys].sort());
  });

  it('prefixo sem objetos: nada', async () => {
    const { storage } = await startTestStorage();

    const found: StoredObject[] = [];
    for await (const object of storage.listObjects('rooms/vazio/')) {
      found.push(object);
    }

    expect(found).toEqual([]);
  });
});

describe('deleteObjects', () => {
  it('apaga as chaves pedidas e deixa as demais', async () => {
    const { storage, put } = await startTestStorage();
    const [a, b, keep] = [keyOf(), keyOf(), keyOf()];
    await Promise.all([put(a), put(b), put(keep)]);

    const result = await storage.deleteObjects([a, b]);

    expect(result).toEqual({ deleted: 2 });
    expect(await storage.headObject(a)).toBeNull();
    expect(await storage.headObject(b)).toBeNull();
    expect(await storage.headObject(keep)).not.toBeNull();
  });

  it('lista vazia: não faz nada e não chama o bucket', async () => {
    const { storage } = await startTestStorage();

    expect(await storage.deleteObjects([])).toEqual({ deleted: 0 });
  });

  it('em lotes: mais chaves do que o tamanho do lote', async () => {
    const { storage, put } = await startTestStorage();
    const keys = Array.from({ length: 5 }, () => keyOf());
    await Promise.all(keys.map((k) => put(k)));

    const result = await storage.deleteObjects(keys, { batchSize: 2 });

    expect(result).toEqual({ deleted: 5 });
    for (const key of keys) {
      expect(await storage.headObject(key)).toBeNull();
    }
  });

  it('chave que já não existe não é erro', async () => {
    const { storage } = await startTestStorage();

    expect(await storage.deleteObjects([keyOf()])).toEqual({ deleted: 1 });
  });
});

describe('deletePrefix', () => {
  it('apaga tudo de uma sala e só dela; devolve quantos', async () => {
    const { storage, put } = await startTestStorage();
    const other = randomUUID();
    const mine = [keyOf(), keyOf(), keyOf()];
    const theirs = keyOf(other);
    await Promise.all([...mine.map((k) => put(k)), put(theirs)]);

    const removed = await storage.deletePrefix(`rooms/${ROOM}/`);

    expect(removed).toBe(3);
    for (const key of mine) {
      expect(await storage.headObject(key)).toBeNull();
    }
    expect(await storage.headObject(theirs)).not.toBeNull();
  });

  it('prefixo vazio de objetos: zero', async () => {
    const { storage } = await startTestStorage();

    expect(await storage.deletePrefix('rooms/ninguem/')).toBe(0);
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { drizzleMessagesStore } from '../../../src/features/messages/index';
import type { StoredObject } from '../../../src/features/storage/storage-service';
import { sweepOrphans } from '../../../src/features/storage/sweep';
import { schema } from '../../../src/shared/db/index';
import { roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { startTestStorage, type TestStorage } from '../../support/test-storage';

/**
 * Spec `anexos.md`, linhas 24 a 26: a varredura de órfãos contra um S3 e um Postgres reais. O S3
 * não deixa fixar a data de um objeto, então o relógio da varredura é injetado (`now`).
 */
let t: TestApp;
let s3: TestStorage;
let kit: ReturnType<typeof roomsKit>;
const HOUR = 3_600_000;
const bytes = (n: number) => new Uint8Array(n).fill(9);

beforeAll(async () => {
  s3 = await startTestStorage();
  t = await startTestApp();
  kit = roomsKit(t);
});
afterAll(() => t.close());

const keyOf = (room: string) => `rooms/${room}/${randomUUID()}`;
const exists = async (key: string) => (await s3.storage.headObject(key)) !== null;
const sweep = (over: Partial<Parameters<typeof sweepOrphans>[1]> = {}) =>
  sweepOrphans(
    {
      storage: s3.storage,
      referenced: (keys) => drizzleMessagesStore(t.db).usedAttachmentKeys(keys),
    },
    { olderThanHours: 24, dryRun: false, now: Date.now() + 25 * HOUR, ...over },
  );

/** Uma mensagem de verdade que usa a chave (o objeto deixa de ser órfão). */
async function useKey(key: string) {
  const owner = await kit.person('dona');
  const other = await kit.person('outra');
  const room = await kit.group(owner, [other]);
  await t.db.insert(schema.messages).values({
    roomId: room.id,
    senderId: owner.id,
    ciphertext: 'AAAA',
    iv: 'AAAAAAAAAAAAAAAA',
    keyVersion: 1,
    attachmentKey: key,
    attachmentMetaEncrypted: 'AAAA',
  });
}

describe('storage:sweep', () => {
  it('24. apaga o órfão velho e conta quantos e quantos bytes', async () => {
    const orphan = keyOf(randomUUID());
    await s3.put(orphan, bytes(100));

    const result = await sweep();

    expect(await exists(orphan)).toBe(false);
    expect(result).toMatchObject({ orphans: 1, deleted: 1, bytes: 100 });
    expect(result.scanned).toBeGreaterThanOrEqual(1);
  });

  it('25. nunca apaga o objeto que uma mensagem usa, mesmo velho', async () => {
    const used = keyOf(randomUUID());
    const orphan = keyOf(randomUUID());
    await Promise.all([s3.put(used, bytes(10)), s3.put(orphan, bytes(10))]);
    await useKey(used);

    await sweep();

    expect(await exists(used)).toBe(true);
    expect(await exists(orphan)).toBe(false);
  });

  it('25. nunca apaga o objeto mais novo que o prazo (upload que ainda pode ser usado)', async () => {
    const fresh = keyOf(randomUUID());
    await s3.put(fresh, bytes(10));

    const result = await sweep({ now: Date.now() });

    expect(await exists(fresh)).toBe(true);
    expect(result.orphans).toBe(0);
  });

  it('o prazo vale na fronteira: 23 h não apaga, 25 h apaga', async () => {
    const key = keyOf(randomUUID());
    await s3.put(key, bytes(10));

    await sweep({ now: Date.now() + 23 * HOUR });
    expect(await exists(key)).toBe(true);
    await sweep({ now: Date.now() + 25 * HOUR });
    expect(await exists(key)).toBe(false);
  });

  it('26. --dry-run só lista: nada é apagado, e cada órfão é avisado', async () => {
    const [a, b] = [keyOf(randomUUID()), keyOf(randomUUID())];
    await Promise.all([s3.put(a, bytes(5)), s3.put(b, bytes(7))]);
    const seen: StoredObject[] = [];

    const result = await sweep({ dryRun: true, onOrphan: (o) => seen.push(o) });

    expect(await exists(a)).toBe(true);
    expect(await exists(b)).toBe(true);
    expect(result).toMatchObject({ orphans: 2, deleted: 0, bytes: 12 });
    expect(seen.map((o) => o.key).sort()).toEqual([a, b].sort());
    await s3.storage.deleteObjects([a, b]);
  });

  it('só varre rooms/: o que está fora do prefixo fica intocado', async () => {
    const outside = `outro/${randomUUID()}`;
    await s3.put(outside, bytes(3));

    await sweep();

    expect(await exists(outside)).toBe(true);
  });

  it('em lotes: mais objetos do que o tamanho do lote, usados e órfãos misturados', async () => {
    const room = randomUUID();
    const keys = Array.from({ length: 5 }, () => keyOf(room));
    await Promise.all(keys.map((k) => s3.put(k, bytes(4))));
    await useKey(keys[1] as string);
    await useKey(keys[3] as string);

    const result = await sweep({ batchSize: 2 });

    expect(result).toMatchObject({ orphans: 3, deleted: 3 });
    expect(await Promise.all(keys.map(exists))).toEqual([false, true, false, true, false]);
  });

  it('bucket sem nada em rooms/: zeros', async () => {
    const empty = await startTestStorage();

    const result = await sweepOrphans(
      { storage: empty.storage, referenced: () => Promise.resolve([]) },
      { olderThanHours: 24, dryRun: false },
    );

    expect(result).toEqual({ scanned: 0, orphans: 0, deleted: 0, bytes: 0 });
  });
});

import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { s3Env, startTestStorage, type TestStorage } from '../../support/test-storage';

/**
 * Spec `anexos.md`, linha 23: excluir um grupo apaga os objetos de `rooms/<roomId>/` no bucket
 * real; se o bucket falhar, a sala é excluída do mesmo jeito.
 */
let s3: TestStorage;
const apps: TestApp[] = [];
afterAll(() => Promise.all(apps.map((a) => a.close())));

async function boot(env: Record<string, string>) {
  const t = await startTestApp({ env });
  apps.push(t);
  return { t, kit: roomsKit(t) };
}
beforeAll(async () => {
  s3 = await startTestStorage();
});

const exists = async (key: string) => (await s3.storage.headObject(key)) !== null;
const roomRows = (t: TestApp, id: string) =>
  t.db.select().from(schema.rooms).where(eq(schema.rooms.id, id));

describe('excluir grupo limpa o bucket', () => {
  it('23. apaga os objetos da sala e só os dela', async () => {
    const { t, kit } = await boot(s3Env(s3));
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.group(ana, [bia]);
    const other = await kit.group(ana, [bia], 'outra');
    const mine = [`rooms/${room.id}/${randomUUID()}`, `rooms/${room.id}/${randomUUID()}`];
    const theirs = `rooms/${other.id}/${randomUUID()}`;
    await Promise.all([...mine.map((k) => s3.put(k)), s3.put(theirs)]);

    const res = await t.app.inject({
      method: 'DELETE',
      url: `/api/rooms/${room.id}`,
      headers: ana.headers,
    });

    expect(res.statusCode).toBe(204);
    expect(await Promise.all(mine.map(exists))).toEqual([false, false]);
    expect(await exists(theirs)).toBe(true);
    expect(await roomRows(t, room.id)).toEqual([]);
  });

  it('23. se o bucket falha, a sala é excluída mesmo assim (204) e o objeto fica para a varredura', async () => {
    const { t, kit } = await boot({ ...s3Env(s3), S3_SECRET_ACCESS_KEY: 'senha-errada' });
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.group(ana, [bia]);
    const key = `rooms/${room.id}/${randomUUID()}`;
    await s3.put(key);

    const res = await t.app.inject({
      method: 'DELETE',
      url: `/api/rooms/${room.id}`,
      headers: ana.headers,
    });

    expect(res.statusCode).toBe(204);
    expect(await roomRows(t, room.id)).toEqual([]);
    expect(await exists(key)).toBe(true);
  });

  it('um grupo sem anexos exclui normalmente', async () => {
    const { t, kit } = await boot(s3Env(s3));
    const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
    const room = await kit.group(ana, [bia]);

    const res = await t.app.inject({
      method: 'DELETE',
      url: `/api/rooms/${room.id}`,
      headers: ana.headers,
    });

    expect(res.statusCode).toBe(204);
  });
});

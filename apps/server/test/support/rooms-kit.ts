import { randomUUID } from 'node:crypto';
import { type RoomDetail, roomDetailSchema } from '@myrooms/shared-types';
import { eq } from 'drizzle-orm';
import { schema } from '../../src/shared/db/index';
import type { TestApp } from './test-app';

/** Envelope de RoomKey de mentira: 126 bytes em Base64. O servidor só confere o formato. */
export const ENV = 'A'.repeat(168);

/** Ferramentas dos testes de salas: gente com cofre, amizades, salas e envelopes. */
export function roomsKit(t: TestApp) {
  let counter = 0;
  /** Ids únicos por arquivo: os limites de taxa vivem no Valkey, que os arquivos do mesmo worker compartilham. */
  const run = randomUUID().slice(0, 8);

  /** Usuário novo, com chave pública (a menos que `keys: false`). Cada teste usa gente própria. */
  async function person(name: string, opts: { keys?: boolean } = {}) {
    counter++;
    const user = {
      id: `u${counter}-${name}-${run}`,
      email: `${name}${counter}-${run}@example.com`,
      name,
      role: 'user',
    } as const;
    await t.seedUser(user);
    if (opts.keys !== false) {
      await t.db
        .update(schema.users)
        .set({ publicKey: 'BBBB' })
        .where(eq(schema.users.id, user.id));
    }
    return { ...user, headers: t.as(user) };
  }
  type Person = Awaited<ReturnType<typeof person>>;

  const befriend = (
    a: Person,
    b: Person,
    status: 'accepted' | 'blocked' | 'pending' = 'accepted',
  ) =>
    t.db
      .insert(schema.friendships)
      .values({ requesterId: a.id, addresseeId: b.id, status })
      .onConflictDoNothing();

  const env = (...who: Person[]) => who.map((p) => ({ userId: p.id, encryptedRoomKey: ENV }));

  const post = (as: Person, payload: unknown) =>
    t.app.inject({
      method: 'POST',
      url: '/api/rooms',
      headers: as.headers,
      payload: payload as object,
    });

  /** Grupo criado pela API: quem cria precisa ser amiga/o de todos. */
  async function group(owner: Person, others: Person[], name = 'casa'): Promise<RoomDetail> {
    await Promise.all(others.map((o) => befriend(owner, o)));
    const res = await post(owner, { type: 'group', name, members: env(owner, ...others) });
    if (res.statusCode !== 201) {
      throw new Error(`grupo não criado: ${res.body}`);
    }
    return roomDetailSchema.parse(res.json());
  }

  async function dm(a: Person, b: Person): Promise<RoomDetail> {
    await befriend(a, b);
    const res = await post(a, { type: 'dm', members: env(a, b) });
    if (res.statusCode !== 201) {
      throw new Error(`DM não criada: ${res.body}`);
    }
    return roomDetailSchema.parse(res.json());
  }

  return { person, befriend, env, post, group, dm };
}

export type RoomsKit = ReturnType<typeof roomsKit>;
export type KitPerson = Awaited<ReturnType<RoomsKit['person']>>;

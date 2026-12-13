import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Spec `salas-chat.md`, Fase 1 do plano: o banco guarda envelopes por versão, uma DM por par e
 * mensagens com `key_version`. Nada aqui é regra de rota: são garantias do próprio schema.
 */
let t: TestApp;
const ana = { id: 'user-ana', email: 'ana@example.com', role: 'user' } as const;
const bia = { id: 'user-bia', email: 'bia@example.com', role: 'user' } as const;

const UNIQUE_VIOLATION = { cause: { code: '23505' } };
const NOT_NULL_VIOLATION = { cause: { code: '23502' } };

beforeAll(async () => {
  t = await startTestApp();
  await Promise.all([ana, bia].map((u) => t.seedUser(u)));
});
afterAll(() => t.close());

const room = async (values: Partial<typeof schema.rooms.$inferInsert> = {}) => {
  const [row] = await t.db
    .insert(schema.rooms)
    .values({ type: 'group', name: 'casa', ownerId: ana.id, ...values })
    .returning();
  if (!row) {
    throw new Error('sala não criada');
  }
  return row;
};

describe('rooms', () => {
  it('a sala nasce na versão de chave 1', async () => {
    expect((await room()).keyVersion).toBe(1);
  });

  it('duas DMs do mesmo par não existem (dm_pair_key único)', async () => {
    const key = `${ana.id}:${bia.id}`;
    await room({ type: 'dm', name: null, dmPairKey: key });

    await expect(room({ type: 'dm', name: null, dmPairKey: key })).rejects.toMatchObject(
      UNIQUE_VIOLATION,
    );
  });

  it('grupos (sem dm_pair_key) não colidem entre si', async () => {
    await expect(Promise.all([room(), room()])).resolves.toHaveLength(2);
  });
});

describe('room_members', () => {
  it('o envelope saiu da tabela de membros e há marcador de leitura', async () => {
    const columns = await t.db.execute<{ name: string }>(
      sql`select column_name as name from information_schema.columns where table_name = 'room_members'`,
    );
    const names = columns.rows.map((c) => c.name);

    expect(names).not.toContain('encrypted_room_key');
    expect(names).toContain('last_read_at');
  });

  it('last_read_at nasce preenchido (entrar na sala conta como ter lido até aqui)', async () => {
    const r = await room();
    await t.db.insert(schema.roomMembers).values({ roomId: r.id, userId: ana.id });

    const [member] = await t.db
      .select()
      .from(schema.roomMembers)
      .where(eq(schema.roomMembers.roomId, r.id));

    expect(member?.lastReadAt).toBeInstanceOf(Date);
  });
});

describe('room_key_envelopes', () => {
  const envelope = (roomId: string, userId: string, keyVersion: number) =>
    t.db
      .insert(schema.roomKeyEnvelopes)
      .values({ roomId, userId, keyVersion, encryptedRoomKey: 'AAAA' });

  it('um envelope por (sala, membro, versão); outra versão é livre', async () => {
    const r = await room();
    await envelope(r.id, ana.id, 1);

    await expect(envelope(r.id, ana.id, 1)).rejects.toMatchObject(UNIQUE_VIOLATION);
    await expect(envelope(r.id, ana.id, 2)).resolves.toBeDefined();
    await expect(envelope(r.id, bia.id, 1)).resolves.toBeDefined();
  });

  it('apagar a sala apaga os envelopes', async () => {
    const r = await room();
    await envelope(r.id, ana.id, 1);

    await t.db.delete(schema.rooms).where(eq(schema.rooms.id, r.id));

    const left = await t.db
      .select()
      .from(schema.roomKeyEnvelopes)
      .where(eq(schema.roomKeyEnvelopes.roomId, r.id));
    expect(left).toEqual([]);
  });
});

describe('messages', () => {
  const message = (roomId: string, extra: Record<string, unknown> = {}) =>
    t.db.insert(schema.messages).values({
      roomId,
      senderId: ana.id,
      ciphertext: 'AAAA',
      iv: 'AAAAAAAAAAAAAAAA',
      ...extra,
    } as typeof schema.messages.$inferInsert);

  it('key_version é obrigatória', async () => {
    const r = await room();

    await expect(message(r.id)).rejects.toMatchObject(NOT_NULL_VIOLATION);
    await expect(message(r.id, { keyVersion: 1 })).resolves.toBeDefined();
  });

  describe('anexos (spec anexos.md, item 16)', () => {
    const Key = (n: string) => `rooms/x/${n}`;

    it('o mesmo attachment_key não vale em duas mensagens (índice único parcial)', async () => {
      const r = await room();
      await message(r.id, {
        keyVersion: 1,
        attachmentKey: Key('a'),
        attachmentMetaEncrypted: 'AAAA',
      });

      await expect(
        message(r.id, { keyVersion: 1, attachmentKey: Key('a'), attachmentMetaEncrypted: 'AAAA' }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });

    it('vale também entre salas diferentes (a chave é global no bucket)', async () => {
      const [r1, r2] = [await room(), await room()];
      await message(r1.id, {
        keyVersion: 1,
        attachmentKey: Key('b'),
        attachmentMetaEncrypted: 'AAAA',
      });

      await expect(
        message(r2.id, { keyVersion: 1, attachmentKey: Key('b'), attachmentMetaEncrypted: 'AAAA' }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });

    it('mensagens sem anexo não colidem (o índice só vale onde a chave existe)', async () => {
      const r = await room();

      await expect(message(r.id, { keyVersion: 1 })).resolves.toBeDefined();
      await expect(message(r.id, { keyVersion: 1 })).resolves.toBeDefined();
    });
  });
});

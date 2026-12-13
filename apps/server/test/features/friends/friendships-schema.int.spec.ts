import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/** Spec `amigos-presenca.md`, linha 11: uma linha por par de usuários, em qualquer direção. */
let t: TestApp;
const ana = { id: 'user-ana', email: 'ana@example.com', role: 'user' } as const;
const bia = { id: 'user-bia', email: 'bia@example.com', role: 'user' } as const;
const caio = { id: 'user-caio', email: 'caio@example.com', role: 'user' } as const;

beforeAll(async () => {
  t = await startTestApp();
  await Promise.all([ana, bia, caio].map((u) => t.seedUser(u)));
});
afterAll(() => t.close());

/** Código do Postgres para violação de unicidade (o Drizzle embrulha o erro em `cause`). */
const UNIQUE_VIOLATION = { cause: { code: '23505' } };

const request = (from: string, to: string) =>
  t.db.insert(schema.friendships).values({ requesterId: from, addresseeId: to });

describe('friendships: índice único do par sem direção', () => {
  it('recusa o pedido no sentido contrário ao que já existe', async () => {
    await request(ana.id, bia.id);
    await expect(request(bia.id, ana.id)).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it('recusa repetir o mesmo sentido', async () => {
    await request(caio.id, ana.id);
    await expect(request(caio.id, ana.id)).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it('só uma de duas inserções cruzadas e simultâneas passa', async () => {
    const d = { id: 'user-dani', email: 'dani@example.com', role: 'user' } as const;
    const e = { id: 'user-edu', email: 'edu@example.com', role: 'user' } as const;
    await Promise.all([t.seedUser(d), t.seedUser(e)]);

    const results = await Promise.allSettled([request(d.id, e.id), request(e.id, d.id)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('pares diferentes continuam livres', async () => {
    await expect(request(bia.id, caio.id)).resolves.toBeDefined();
  });
});

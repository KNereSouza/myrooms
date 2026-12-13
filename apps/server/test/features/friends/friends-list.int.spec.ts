import { friendsListSchema } from '@myrooms/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/** Spec `amigos-presenca.md`, linhas 27, 28 e 30: `GET /api/friends` (presença no passo 7). */
let t: TestApp;
interface TestUser {
  id: string;
  email: string;
  role: 'user';
}
const user = (name: string): TestUser => ({
  id: `user-${name}`,
  email: `${name}@example.com`,
  role: 'user',
});

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());

const list = (as: TestUser) =>
  t.app.inject({ method: 'GET', url: '/api/friends', headers: t.as(as) });

const link = (from: TestUser, to: TestUser, status: 'pending' | 'accepted' | 'blocked') =>
  t.db.insert(schema.friendships).values({ requesterId: from.id, addresseeId: to.id, status });

const idsOf = (rows: { user: { id: string } }[]) => rows.map((r) => r.user.id);

describe('GET /api/friends', () => {
  it('27. cada linha cai na lista certa', async () => {
    const [ana, amiga, pediu, pedida, bloqueada] = ['ana', 'amiga', 'pediu', 'pedida', 'bloq'].map(
      user,
    ) as TestUser[] as [TestUser, TestUser, TestUser, TestUser, TestUser];
    await Promise.all([ana, amiga, pediu, pedida, bloqueada].map((u) => t.seedUser(u)));
    await link(amiga, ana, 'accepted'); // amizade iniciada pela outra
    await link(pediu, ana, 'pending'); // recebido
    await link(ana, pedida, 'pending'); // enviado
    await link(ana, bloqueada, 'blocked'); // eu bloqueei

    const res = await list(ana);

    expect(res.statusCode).toBe(200);
    const body = friendsListSchema.parse(res.json());
    expect(idsOf(body.friends)).toEqual([amiga.id]);
    expect(idsOf(body.incoming)).toEqual([pediu.id]);
    expect(idsOf(body.outgoing)).toEqual([pedida.id]);
    expect(idsOf(body.blocked)).toEqual([bloqueada.id]);
  });

  it('o outro lado da mesma amizade enxerga o espelho', async () => {
    const [x, y] = [user('x1'), user('y1')] as [TestUser, TestUser];
    await Promise.all([x, y].map((u) => t.seedUser(u)));
    await link(x, y, 'pending');

    const sender = friendsListSchema.parse((await list(x)).json());
    const receiver = friendsListSchema.parse((await list(y)).json());

    expect(idsOf(sender.outgoing)).toEqual([y.id]);
    expect(idsOf(receiver.incoming)).toEqual([x.id]);
  });

  it('28. quem foi bloqueado não vê a linha em nenhuma lista', async () => {
    const [ana, bia] = [user('ana2'), user('bia2')] as [TestUser, TestUser];
    await Promise.all([ana, bia].map((u) => t.seedUser(u)));
    await link(bia, ana, 'blocked'); // a Bia bloqueou a Ana

    const body = friendsListSchema.parse((await list(ana)).json());

    expect(body).toEqual({ friends: [], incoming: [], outgoing: [], blocked: [] });
  });

  it('30. traz só dados públicos do outro usuário: nunca e-mail nem cofre', async () => {
    const [ana, bia] = [user('ana3'), user('bia3')] as [TestUser, TestUser];
    await Promise.all([ana, bia].map((u) => t.seedUser(u)));
    await link(bia, ana, 'accepted');

    const res = await list(ana);
    const friend = res.json().friends[0];

    expect(Object.keys(friend.user).sort()).toEqual(['id', 'image', 'name', 'publicKey']);
    expect(res.body).not.toContain(bia.email);
  });

  it('sem presença ainda, amigos vêm como offline', async () => {
    const [ana, bia] = [user('ana4'), user('bia4')] as [TestUser, TestUser];
    await Promise.all([ana, bia].map((u) => t.seedUser(u)));
    await link(bia, ana, 'accepted');

    const body = friendsListSchema.parse((await list(ana)).json());

    expect(body.friends).toMatchObject([{ presence: 'offline' }]);
  });

  it('usuário sem amizades recebe quatro listas vazias', async () => {
    const solo = user('solo');
    await t.seedUser(solo);

    expect((await list(solo)).json()).toEqual({
      friends: [],
      incoming: [],
      outgoing: [],
      blocked: [],
    });
  });

  it('exige sessão (401)', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/friends' });
    expect(res.statusCode).toBe(401);
  });
});

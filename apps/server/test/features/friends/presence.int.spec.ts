import { friendsListSchema } from '@myrooms/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';
import { openSocket, type TestSocket } from '../../support/ws-client';

/** Spec `amigos-presenca.md`, linhas 29 e 31 a 41: presença em tempo real, WebSocket e Valkey reais. */
let t: TestApp;
let base: string;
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
  base = await t.listen();
});
const open: TestSocket[] = [];
afterAll(async () => {
  await Promise.all(open.map((s) => s.close()));
  await t.close();
});

const connect = async (as: TestUser) => {
  const socket = await openSocket(base, t.as(as));
  open.push(socket);
  return socket;
};

let n = 0;
/** Cria `count` usuários novos, já cadastrados. */
async function users(count: number) {
  const list = Array.from({ length: count }, () => user(`p${++n}`));
  await Promise.all(list.map((u) => t.seedUser(u)));
  return list as [TestUser, TestUser, TestUser, TestUser];
}
const link = (a: TestUser, b: TestUser, status: 'pending' | 'accepted' | 'blocked' = 'accepted') =>
  t.db.insert(schema.friendships).values({ requesterId: a.id, addresseeId: b.id, status });
const key = (u: TestUser) => t.kv.get(`presence:${u.id}`);
const friendsOf = async (as: TestUser) =>
  friendsListSchema.parse(
    (await t.app.inject({ method: 'GET', url: '/api/friends', headers: t.as(as) })).json(),
  ).friends;

describe('GET /api/friends traz a presença', () => {
  it('29. online, ausente e offline', async () => {
    const [ana, bia, caio, dani] = await users(4);
    await Promise.all([link(bia, ana), link(caio, ana), link(dani, ana)]);
    const [sBia, sCaio] = await Promise.all([connect(bia), connect(caio)]);
    sCaio.send({ type: 'presence.set', status: 'away' });
    await sCaio.settle();
    void sBia;

    const byId = Object.fromEntries((await friendsOf(ana)).map((f) => [f.user.id, f.presence]));

    expect(byId).toEqual({ [bia.id]: 'online', [caio.id]: 'away', [dani.id]: 'offline' });
  });
});

describe('transmissão para amigos', () => {
  it('31. quando o amigo conecta, o outro recebe online', async () => {
    const [ana, bia] = await users(2);
    await link(ana, bia);
    const sAna = await connect(ana);

    await connect(bia);
    await sAna.settle();

    expect(sAna.presence()).toEqual([{ userId: bia.id, status: 'online' }]);
  });

  it('32. ao conectar, recebe o retrato de quem já está online ou ausente (e só deles)', async () => {
    const [ana, bia, caio, dani] = await users(4);
    await Promise.all([link(bia, ana), link(caio, ana), link(dani, ana)]);
    await connect(bia);
    const sCaio = await connect(caio);
    sCaio.send({ type: 'presence.set', status: 'away' });
    await sCaio.settle();

    const sAna = await connect(ana); // a Dani está offline

    expect(sAna.presence().sort((x, y) => x.userId.localeCompare(y.userId))).toEqual(
      [
        { userId: bia.id, status: 'online' },
        { userId: caio.id, status: 'away' },
      ].sort((x, y) => x.userId.localeCompare(y.userId)),
    );
  });

  it('33. segundo aparelho não gera novo evento (continua online)', async () => {
    const [ana, bia] = await users(2);
    await link(ana, bia);
    const sAna = await connect(ana);
    await connect(bia);
    await sAna.settle();
    const before = sAna.presence().length;

    await connect(bia); // celular
    await sAna.settle();

    expect(sAna.presence()).toHaveLength(before);
  });

  it('34. fechar um aparelho não muda nada; fechar o último avisa offline', async () => {
    const [ana, bia] = await users(2);
    await link(ana, bia);
    const sAna = await connect(ana);
    const desktop = await connect(bia);
    const celular = await connect(bia);
    await sAna.settle();
    const before = sAna.presence().length;

    await desktop.close();
    await sAna.settle();
    expect(sAna.presence()).toHaveLength(before);
    expect(await key(bia)).toBe('online');

    await celular.close();
    await expect.poll(() => sAna.presence().at(-1)).toEqual({ userId: bia.id, status: 'offline' });
    expect(await key(bia)).toBeNull();
  });

  it('35. presence.set away e online: Valkey e amigo acompanham; repetir não duplica', async () => {
    const [ana, bia] = await users(2);
    await link(ana, bia);
    const sAna = await connect(ana);
    const sBia = await connect(bia);
    await sAna.settle();

    sBia.send({ type: 'presence.set', status: 'away' });
    await sBia.settle();
    sBia.send({ type: 'presence.set', status: 'away' });
    await sBia.settle();
    expect(await key(bia)).toBe('away');

    sBia.send({ type: 'presence.set', status: 'online' });
    await sBia.settle();
    await sAna.settle();

    expect(sAna.presence()).toEqual([
      { userId: bia.id, status: 'online' },
      { userId: bia.id, status: 'away' },
      { userId: bia.id, status: 'online' },
    ]);
  });

  it('36. ping de quem está ausente só renova o prazo: continua away', async () => {
    const [bia] = await users(1);
    const sBia = await connect(bia);
    sBia.send({ type: 'presence.set', status: 'away' });
    await sBia.settle();

    await sBia.settle(); // outro ping
    const ttl = await t.kv.ttl(`presence:${bia.id}`);

    expect(await key(bia)).toBe('away');
    expect(ttl).toBeGreaterThan(50);
  });

  it('ping com a chave já expirada recoloca online (o aparelho segue conectado)', async () => {
    const [bia] = await users(1);
    const sBia = await connect(bia);
    await t.kv.del(`presence:${bia.id}`);

    await sBia.settle();

    expect(await key(bia)).toBe('online');
  });

  it('37. presence.set offline é recusado e nada muda', async () => {
    const [ana, bia] = await users(2);
    await link(ana, bia);
    const sAna = await connect(ana);
    const sBia = await connect(bia);
    await sAna.settle();
    const before = sAna.presence().length;

    sBia.send(JSON.stringify({ type: 'presence.set', status: 'offline' }));
    await sBia.settle();
    await sAna.settle();

    expect(sBia.events.at(-1)).toMatchObject({ type: 'error', code: 'INVALID_EVENT' });
    expect(await key(bia)).toBe('online');
    expect(sAna.presence()).toHaveLength(before);
  });

  it.each(['pending', 'blocked', 'nenhuma'] as const)(
    '38. sem amizade aceita (%s): nenhum evento de presença',
    async (relation) => {
      const [ana, bia] = await users(2);
      if (relation !== 'nenhuma') {
        await link(ana, bia, relation);
      }
      const sAna = await connect(ana);

      const sBia = await connect(bia);
      sBia.send({ type: 'presence.set', status: 'away' });
      await sBia.settle();
      await sAna.settle();

      expect(sAna.presence()).toEqual([]);
      expect(sBia.presence()).toEqual([]); // nem o retrato inicial
    },
  );
});

describe('amizade que muda com os dois conectados', () => {
  it('39. aceitar: cada um recebe a presença do outro', async () => {
    const [ana, bia] = await users(2);
    const sAna = await connect(ana);
    const sBia = await connect(bia);
    const [row] = await link(ana, bia, 'pending').returning();

    await t.app.inject({
      method: 'PATCH',
      url: `/api/friends/${row?.id}`,
      headers: t.as(bia),
      payload: { action: 'accept' },
    });
    await Promise.all([sAna.settle(), sBia.settle()]);

    expect(sAna.presence()).toEqual([{ userId: bia.id, status: 'online' }]);
    expect(sBia.presence()).toEqual([{ userId: ana.id, status: 'online' }]);
  });

  it('39. pedidos cruzados: idem', async () => {
    const [ana, bia] = await users(2);
    const sAna = await connect(ana);
    const sBia = await connect(bia);
    const ask = (from: TestUser, to: TestUser) =>
      t.app.inject({
        method: 'POST',
        url: '/api/friends/requests',
        headers: t.as(from),
        payload: { addresseeEmail: to.email },
      });
    await ask(bia, ana);
    await ask(ana, bia);
    await Promise.all([sAna.settle(), sBia.settle()]);

    expect(sAna.presence()).toEqual([{ userId: bia.id, status: 'online' }]);
    expect(sBia.presence()).toEqual([{ userId: ana.id, status: 'online' }]);
  });

  it('39. se o outro está offline, aceitar não manda presença', async () => {
    const [ana, bia] = await users(2);
    const sBia = await connect(bia);
    const [row] = await link(ana, bia, 'pending').returning();

    await t.app.inject({
      method: 'PATCH',
      url: `/api/friends/${row?.id}`,
      headers: t.as(bia),
      payload: { action: 'accept' },
    });
    await sBia.settle();

    expect(sBia.presence()).toEqual([]);
  });

  it.each(['desfazer', 'bloquear'] as const)(
    '40. depois de %s, a presença não chega mais',
    async (how) => {
      const [ana, bia] = await users(2);
      const [row] = await link(ana, bia).returning();
      const sAna = await connect(ana);
      const sBia = await connect(bia);
      await Promise.all([sAna.settle(), sBia.settle()]);

      await (how === 'desfazer'
        ? t.app.inject({ method: 'DELETE', url: `/api/friends/${row?.id}`, headers: t.as(ana) })
        : t.app.inject({
            method: 'PATCH',
            url: `/api/friends/${row?.id}`,
            headers: t.as(ana),
            payload: { action: 'block' },
          }));
      const before = [sAna.presence().length, sBia.presence().length];
      sBia.send({ type: 'presence.set', status: 'away' });
      sAna.send({ type: 'presence.set', status: 'away' });
      await Promise.all([sAna.settle(), sBia.settle()]);

      expect([sAna.presence().length, sBia.presence().length]).toEqual(before);
    },
  );
});

describe('fim da conexão', () => {
  it('41. ausente que fecha o último aparelho: a chave é apagada', async () => {
    const [bia] = await users(1);
    const sBia = await connect(bia);
    sBia.send({ type: 'presence.set', status: 'away' });
    await sBia.settle();

    await sBia.close();

    await expect.poll(() => key(bia)).toBeNull();
  });
});

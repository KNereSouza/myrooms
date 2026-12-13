import { once } from 'node:events';
import { type ServerWsEvent, serverWsEventSchema } from '@myrooms/shared-types';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Spec `amigos-presenca.md`, linhas 3, 10, 15, 19, 21 e 22 (e os silêncios das linhas 18 e 23):
 * eventos `friendship.update` e `friendship.removed` pelo WebSocket real.
 */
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
afterAll(() => t.close());

const sockets: WebSocket[] = [];
afterAll(() => {
  for (const ws of sockets) {
    ws.close();
  }
});

/** Conexão que guarda os eventos de amizade; `settle()` espera tudo o que já foi enviado. */
async function listen(as: TestUser) {
  const events: ServerWsEvent[] = [];
  const ws = new WebSocket(`${base}/ws`, { headers: t.as(as) });
  sockets.push(ws);
  ws.on('message', (raw: Buffer) => {
    const event = serverWsEventSchema.parse(JSON.parse(raw.toString('utf8')));
    if (event.type.startsWith('friendship.')) {
      events.push(event);
    }
    if (event.type === 'pong') {
      ws.emit('barrier');
    }
  });
  await once(ws, 'open');
  const settle = async () => {
    const barrier = once(ws, 'barrier');
    ws.send(JSON.stringify({ type: 'ping' }));
    await barrier;
  };
  await settle(); // já registrado no servidor
  return { events, settle };
}

let n = 0;
/** Trio novo (a, b, c) com conexões abertas. `a` e `b` são o par; `c` é um estranho. */
async function setup() {
  n++;
  const [a, b, c] = [user(`a${n}`), user(`b${n}`), user(`c${n}`)] as [TestUser, TestUser, TestUser];
  await Promise.all([a, b, c].map((u) => t.seedUser(u)));
  const [la, lb, lc] = await Promise.all([listen(a), listen(b), listen(c)]);
  return { a, b, c, la, lb, lc };
}

const post = (as: TestUser, to: TestUser) =>
  t.app.inject({
    method: 'POST',
    url: '/api/friends/requests',
    headers: t.as(as),
    payload: { addresseeEmail: to.email },
  });
const patch = (as: TestUser, id: string, action: string) =>
  t.app.inject({
    method: 'PATCH',
    url: `/api/friends/${id}`,
    headers: t.as(as),
    payload: { action },
  });
const del = (as: TestUser, id: string) =>
  t.app.inject({ method: 'DELETE', url: `/api/friends/${id}`, headers: t.as(as) });

const link = async (from: TestUser, to: TestUser, status: 'pending' | 'accepted' | 'blocked') => {
  const [row] = await t.db
    .insert(schema.friendships)
    .values({ requesterId: from.id, addresseeId: to.id, status })
    .returning();
  return row?.id ?? '';
};

describe('pedido', () => {
  it('3. o destinatário recebe friendship.update; quem pediu e terceiros, nada', async () => {
    const { a, b, la, lb, lc } = await setup();

    const res = await post(a, b);
    await Promise.all([la.settle(), lb.settle(), lc.settle()]);

    expect(lb.events).toEqual([{ type: 'friendship.update', friendship: res.json() }]);
    expect(lb.events[0]).toMatchObject({ friendship: { status: 'pending', requesterId: a.id } });
    expect(la.events).toEqual([]);
    expect(lc.events).toEqual([]);
  });

  it('10. pedidos cruzados: os dois recebem friendship.update accepted', async () => {
    const { a, b, la, lb } = await setup();
    await post(b, a);

    await post(a, b);
    await Promise.all([la.settle(), lb.settle()]);

    for (const l of [la, lb]) {
      expect(l.events.at(-1)).toMatchObject({
        type: 'friendship.update',
        friendship: { status: 'accepted' },
      });
    }
  });
});

describe('resposta', () => {
  it('15. aceitar avisa quem pediu (e só ele)', async () => {
    const { a, b, la, lb, lc } = await setup();
    const id = await link(a, b, 'pending');

    await patch(b, id, 'accept');
    await Promise.all([la.settle(), lb.settle(), lc.settle()]);

    expect(la.events).toMatchObject([
      { type: 'friendship.update', friendship: { id, status: 'accepted' } },
    ]);
    expect(lb.events).toEqual([]);
    expect(lc.events).toEqual([]);
  });

  it('18. recusar não avisa ninguém', async () => {
    const { a, b, la, lb } = await setup();
    const id = await link(a, b, 'pending');

    await patch(b, id, 'reject');
    await Promise.all([la.settle(), lb.settle()]);

    expect([...la.events, ...lb.events]).toEqual([]);
  });

  it.each(['pending', 'accepted'] as const)(
    '19. bloquear (%s) manda friendship.removed ao bloqueado, sem dizer que foi bloqueio',
    async (status) => {
      const { a, b, la, lb } = await setup();
      const id = await link(a, b, status);

      await patch(b, id, 'block');
      await Promise.all([la.settle(), lb.settle()]);

      expect(la.events).toEqual([{ type: 'friendship.removed', friendshipId: id }]);
      expect(lb.events).toEqual([]);
    },
  );
});

describe('DELETE', () => {
  it.each(['a', 'b'] as const)(
    '21. desfazer amizade: o outro lado recebe removed (%s desfaz)',
    async (who) => {
      const s = await setup();
      const id = await link(s.a, s.b, 'accepted');
      const other = who === 'a' ? s.lb : s.la;
      const self = who === 'a' ? s.la : s.lb;

      await del(s[who], id);
      await Promise.all([s.la.settle(), s.lb.settle()]);

      expect(other.events).toEqual([{ type: 'friendship.removed', friendshipId: id }]);
      expect(self.events).toEqual([]);
    },
  );

  it('22. quem pediu cancela: o destinatário recebe removed', async () => {
    const { a, b, la, lb } = await setup();
    const id = await link(a, b, 'pending');

    await del(a, id);
    await Promise.all([la.settle(), lb.settle()]);

    expect(lb.events).toEqual([{ type: 'friendship.removed', friendshipId: id }]);
    expect(la.events).toEqual([]);
  });

  it('o destinatário que apaga o pedido pendente não avisa quem pediu (como recusar)', async () => {
    const { a, b, la, lb } = await setup();
    const id = await link(a, b, 'pending');

    await del(b, id);
    await Promise.all([la.settle(), lb.settle()]);

    expect([...la.events, ...lb.events]).toEqual([]);
  });

  it('23. desbloquear não avisa ninguém', async () => {
    const { a, b, la, lb } = await setup();
    const id = await link(a, b, 'blocked');

    await del(a, id);
    await Promise.all([la.settle(), lb.settle()]);

    expect([...la.events, ...lb.events]).toEqual([]);
  });
});

describe('entrega', () => {
  it('chega em todos os aparelhos conectados do usuário', async () => {
    const { a, b } = await setup();
    const second = await listen(b); // segundo aparelho da Bia
    const first = await listen(b);

    await post(a, b);
    await Promise.all([first.settle(), second.settle()]);

    expect(first.events).toHaveLength(1);
    expect(second.events).toHaveLength(1);
  });

  it('quem está offline não quebra a operação (a lista traz o estado ao reconectar)', async () => {
    const [a, b] = [user('off-a'), user('off-b')] as [TestUser, TestUser];
    await Promise.all([a, b].map((u) => t.seedUser(u)));

    const res = await post(a, b);

    expect(res.statusCode).toBe(201);
    expect(
      await t.db.select().from(schema.friendships).where(eq(schema.friendships.addresseeId, b.id)),
    ).toHaveLength(1);
  });
});

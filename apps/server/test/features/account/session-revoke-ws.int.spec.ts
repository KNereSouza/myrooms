import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';
import { openSocket, type TestSocket } from '../../support/ws-client';

/**
 * Spec `navegacao.md`, linhas 14 a 17: encerrar uma sessão (ou banir) derruba a conexão em tempo
 * real dela na hora. Login real; o `settle()` (ping/pong) prova o que **não** aconteceu.
 */
let t: TestApp;
let base: string;
const WEB = 'http://localhost:5173';

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
  base = await t.listen();
  await t.db.insert(schema.allowedEmails).values({ email: 'chefe@example.com', role: 'admin' });
});
afterAll(() => t.close());

async function newUser(name: string) {
  const email = `${name}@example.com`;
  await t.db.insert(schema.allowedEmails).values({ email, role: 'user' });
  return email;
}

async function login(email: string, userAgent = 'ua') {
  const res = await t.signInWithIdToken({
    email,
    name: email.split('@')[0] ?? 'x',
    headers: { 'user-agent': userAgent },
  });
  return res.cookie;
}

async function userId(email: string) {
  const [row] = await t.db.select().from(schema.users).where(eq(schema.users.email, email));
  return row?.id ?? '';
}

const sessions = async (cookie: string) =>
  (
    await t.app.inject({ method: 'GET', url: '/api/account/sessions', headers: { cookie } })
  ).json() as Array<{ id: string; current: boolean }>;

const revoke = (id: string, cookie: string) =>
  t.app.inject({ method: 'DELETE', url: `/api/account/sessions/${id}`, headers: { cookie } });

const open = (cookie: string) => openSocket(base, { cookie });

/** Amizade aceita, para o `presence.update` chegar ao amigo. */
async function befriend(a: string, b: string) {
  await t.db
    .insert(schema.friendships)
    .values({ requesterId: await userId(a), addresseeId: await userId(b), status: 'accepted' });
}

const presenceKey = async (email: string) => `presence:${await userId(email)}`;

describe('encerrar sessão derruba o WebSocket dela', () => {
  it('14. a única conexão cai com 4401 SESSION_REVOKED; a presença vai a offline e o amigo é avisado', async () => {
    const ana = await newUser('ana');
    const bia = await newUser('bia');
    const desktop = await login(ana, 'desktop');
    const second = await login(ana, 'segundo-aparelho');
    const biaCookie = await login(bia);
    await befriend(ana, bia);
    const watcher = await open(biaCookie);
    const anaSocket = await open(desktop);
    await watcher.settle();
    const desktopSession = (await sessions(second)).find((s) => !s.current);

    const res = await revoke(desktopSession?.id ?? '', second);

    expect(res.statusCode).toBe(204);
    expect(await anaSocket.closed).toEqual({ code: 4401, reason: 'SESSION_REVOKED' });
    await expect.poll(async () => t.kv.get(await presenceKey(ana))).toBeNull();
    await expect
      .poll(async () => {
        await watcher.settle();
        return watcher.presence().at(-1);
      })
      .toEqual({ userId: await userId(ana), status: 'offline' });
    await watcher.close();
  });

  it('15. com duas conexões, encerrar só a do celular derruba só ela; segue online', async () => {
    const caio = await newUser('caio');
    const dani = await newUser('dani');
    const desktop = await login(caio, 'desktop');
    const phone = await login(caio, 'celular');
    const daniCookie = await login(dani);
    await befriend(caio, dani);
    const watcher = await open(daniCookie);
    const desktopSocket = await open(desktop);
    const phoneSocket = await open(phone);
    await watcher.settle();
    const phoneSession = (await sessions(desktop)).find((s) => !s.current);
    const before = watcher.presence().length;

    await revoke(phoneSession?.id ?? '', desktop);

    expect(await phoneSocket.closed).toEqual({ code: 4401, reason: 'SESSION_REVOKED' });
    await desktopSocket.settle();
    await watcher.settle();
    expect(await t.kv.get(await presenceKey(caio))).toBe('online');
    expect(watcher.presence().slice(before)).toEqual([]);
    await Promise.all([desktopSocket.close(), watcher.close()]);
  });

  it('16. encerrar todas as outras derruba os sockets delas e mantém o da atual', async () => {
    const edu = await newUser('edu');
    const current = await login(edu, 'atual');
    const other1 = await login(edu, 'outra-1');
    const other2 = await login(edu, 'outra-2');
    const keep = await open(current);
    const gone1 = await open(other1);
    const gone2 = await open(other2);

    const res = await t.app.inject({
      method: 'DELETE',
      url: '/api/account/sessions',
      headers: { cookie: current },
    });

    expect(res.json()).toEqual({ revoked: 2 });
    expect((await gone1.closed).reason).toBe('SESSION_REVOKED');
    expect((await gone2.closed).reason).toBe('SESSION_REVOKED');
    await keep.settle();
    expect(await t.kv.get(await presenceKey(edu))).toBe('online');
    await keep.close();
  });
});

describe('banir derruba as conexões', () => {
  const ban = async (target: string, cookie: string) =>
    t.app.inject({
      method: 'POST',
      url: '/api/auth/admin/ban-user',
      headers: { cookie, origin: WEB, 'content-type': 'application/json' },
      payload: { userId: await userId(target), banReason: 'teste' },
    });

  it('17. o banido tem os sockets fechados com 4403 BANNED', async () => {
    const fabi = await newUser('fabi');
    const admin = await t.signInWithIdToken({ email: 'chefe@example.com', name: 'Chefe' });
    const socket: TestSocket = await open(await login(fabi));

    const res = await ban(fabi, admin.cookie);

    expect(res.statusCode).toBe(200);
    expect(await socket.closed).toEqual({ code: 4403, reason: 'BANNED' });
  });

  it('17b. tentativa de banir sem ser admin não derruba ninguém', async () => {
    const gabi = await newUser('gabi');
    const hugo = await newUser('hugo');
    const gabiSocket = await open(await login(gabi));
    const hugoCookie = await login(hugo);

    const res = await ban(gabi, hugoCookie);

    expect(res.statusCode).not.toBe(200);
    await gabiSocket.settle();
    expect(await t.kv.get(await presenceKey(gabi))).toBe('online');
    await gabiSocket.close();
  });
});

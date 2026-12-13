import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Spec `navegacao.md`, linhas 1 a 13: sessões ativas da conta. Login real (Better Auth), então cada
 * `signInWithIdToken` cria uma sessão de verdade na tabela `sessions`.
 */
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

const DESKTOP_UA = 'Mozilla/5.0 (Macintosh) @myrooms/desktop/0.1.0 Electron/40';
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7) Version/27.2 Mobile Safari/604.1';

async function newUser(name: string) {
  const email = `${name}@example.com`;
  await t.db.insert(schema.allowedEmails).values({ email, role: 'user' });
  return email;
}

async function login(email: string, userAgent: string) {
  const res = await t.signInWithIdToken({
    email,
    name: email.split('@')[0] ?? 'x',
    headers: { 'user-agent': userAgent },
  });
  expect(res.statusCode).toBe(200);
  return res.cookie;
}

const list = (cookie?: string) =>
  t.app.inject({
    method: 'GET',
    url: '/api/account/sessions',
    ...(cookie ? { headers: { cookie } } : {}),
  });

const revoke = (id: string, cookie: string) =>
  t.app.inject({ method: 'DELETE', url: `/api/account/sessions/${id}`, headers: { cookie } });

const revokeOthers = (cookie: string) =>
  t.app.inject({ method: 'DELETE', url: '/api/account/sessions', headers: { cookie } });

interface Item {
  id: string;
  current: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

const items = (res: { json: () => unknown }) => res.json() as Item[];

async function sessionRows(email: string) {
  const [user] = await t.db.select().from(schema.users).where(eq(schema.users.email, email));
  return t.db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.userId, user?.id ?? ''));
}

describe('GET /api/account/sessions', () => {
  it('1. lista as sessões da conta; só a do cookie é "current"', async () => {
    const email = await newUser('ana');
    const desktop = await login(email, DESKTOP_UA);
    await login(email, PHONE_UA);

    const res = await list(desktop);

    expect(res.statusCode).toBe(200);
    const sessions = items(res);
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((s) => s.current)).toHaveLength(1);
    expect(sessions.find((s) => s.current)?.userAgent).toBe(DESKTOP_UA);
    expect(sessions.find((s) => !s.current)?.userAgent).toBe(PHONE_UA);
    for (const s of sessions) {
      expect(Object.keys(s).sort()).toEqual(
        ['createdAt', 'current', 'expiresAt', 'id', 'ipAddress', 'lastSeenAt', 'userAgent'].sort(),
      );
    }
  });

  it('2. nunca devolve o token da sessão', async () => {
    const email = await newUser('beto');
    const cookie = await login(email, DESKTOP_UA);
    await login(email, PHONE_UA);

    const res = await list(cookie);

    const tokens = (await sessionRows(email)).map((r) => r.token);
    expect(tokens).toHaveLength(2);
    for (const token of tokens) {
      expect(res.body).not.toContain(token);
    }
    expect(res.body).not.toMatch(/"token"/);
  });

  it('3. sem sessão: 401', async () => {
    expect((await list()).statusCode).toBe(401);
  });

  it('4. não mostra sessões de outras pessoas', async () => {
    const carla = await newUser('carla');
    const caio = await newUser('caio');
    const carlaCookie = await login(carla, DESKTOP_UA);
    await login(caio, PHONE_UA);
    await login(caio, PHONE_UA);

    const sessions = items(await list(carlaCookie));

    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.userAgent).toBe(DESKTOP_UA);
  });

  it('5. não mostra sessões expiradas', async () => {
    const email = await newUser('dani');
    const cookie = await login(email, DESKTOP_UA);
    await login(email, PHONE_UA);
    const old = (await sessionRows(email)).find((r) => r.userAgent === PHONE_UA);
    await t.db
      .update(schema.sessions)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(schema.sessions.id, old?.id ?? ''));

    const sessions = items(await list(cookie));

    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.current).toBe(true);
  });

  it('6. a atual vem primeiro; as outras por último uso, da mais recente para a mais antiga', async () => {
    const email = await newUser('edu');
    const oldest = await login(email, 'ua-antiga');
    await login(email, 'ua-recente');
    const current = await login(email, DESKTOP_UA);
    const rows = await sessionRows(email);
    const setSeen = (ua: string, at: Date) =>
      t.db
        .update(schema.sessions)
        .set({ updatedAt: at })
        .where(eq(schema.sessions.id, rows.find((r) => r.userAgent === ua)?.id ?? ''));
    await setSeen('ua-antiga', new Date('2026-01-01T00:00:00Z'));
    await setSeen('ua-recente', new Date('2026-06-01T00:00:00Z'));
    // A atual é a mais antiga de todas: só a regra "atual primeiro" a põe no topo.
    await setSeen(DESKTOP_UA, new Date('2025-01-01T00:00:00Z'));
    expect(oldest).toBeTruthy();

    const sessions = items(await list(current));

    expect(sessions.map((s) => s.userAgent)).toEqual([DESKTOP_UA, 'ua-recente', 'ua-antiga']);
  });

  it('7. IPv4 mapeado em IPv6 vira IPv4; IP nulo continua nulo', async () => {
    const email = await newUser('fabi');
    const cookie = await login(email, DESKTOP_UA);
    await login(email, PHONE_UA);
    const rows = await sessionRows(email);
    const set = (ua: string, ip: string | null) =>
      t.db
        .update(schema.sessions)
        .set({ ipAddress: ip })
        .where(eq(schema.sessions.id, rows.find((r) => r.userAgent === ua)?.id ?? ''));
    await set(DESKTOP_UA, '::ffff:203.0.113.7');
    await set(PHONE_UA, null);

    const sessions = items(await list(cookie));

    expect(sessions.find((s) => s.userAgent === DESKTOP_UA)?.ipAddress).toBe('203.0.113.7');
    expect(sessions.find((s) => s.userAgent === PHONE_UA)?.ipAddress).toBeNull();
  });
});

describe('último uso', () => {
  it('o Better Auth atualiza a sessão no máximo a cada hora (precisão do "último uso")', async () => {
    const context = (await t.app.services.auth.$context) as unknown as {
      sessionConfig: { updateAge: number };
    };

    expect(context.sessionConfig.updateAge).toBe(3600);
  });
});

describe('DELETE /api/account/sessions/:id', () => {
  it('9. encerra outra sessão: o cookie dela passa a 401 e some da lista', async () => {
    const email = await newUser('gabi');
    const desktop = await login(email, DESKTOP_UA);
    const phone = await login(email, PHONE_UA);
    const target = items(await list(desktop)).find((s) => !s.current);

    const res = await revoke(target?.id ?? '', desktop);

    expect(res.statusCode).toBe(204);
    expect((await list(phone)).statusCode).toBe(401);
    expect(items(await list(desktop))).toHaveLength(1);
  });

  it('10. a própria sessão: 409 CANNOT_REVOKE_CURRENT e nada é apagado', async () => {
    const email = await newUser('hugo');
    const cookie = await login(email, DESKTOP_UA);
    const current = items(await list(cookie)).find((s) => s.current);

    const res = await revoke(current?.id ?? '', cookie);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'CANNOT_REVOKE_CURRENT' } });
    expect((await list(cookie)).statusCode).toBe(200);
  });

  it('11. sessão de outra pessoa, inexistente ou mal formada: 404 igual, e a alheia segue viva', async () => {
    const ines = await newUser('ines');
    const joao = await newUser('joao');
    const inesCookie = await login(ines, DESKTOP_UA);
    const joaoCookie = await login(joao, PHONE_UA);
    const joaoSession = items(await list(joaoCookie))[0];

    const foreign = await revoke(joaoSession?.id ?? '', inesCookie);
    const missing = await revoke('nao-existe', inesCookie);
    const malformed = await revoke('%00%20../..', inesCookie);

    for (const res of [foreign, missing, malformed]) {
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    }
    expect((await list(joaoCookie)).statusCode).toBe(200);
  });
});

describe('DELETE /api/account/sessions', () => {
  it('12. encerra todas as outras e mantém a atual', async () => {
    const email = await newUser('kaue');
    const current = await login(email, DESKTOP_UA);
    const second = await login(email, PHONE_UA);
    const third = await login(email, 'outro-ua');

    const res = await revokeOthers(current);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ revoked: 2 });
    expect((await list(current)).statusCode).toBe(200);
    expect((await list(second)).statusCode).toBe(401);
    expect((await list(third)).statusCode).toBe(401);
  });

  it('12b. não encerra sessões de outras pessoas', async () => {
    const lara = await newUser('lara');
    const mario = await newUser('mario');
    const laraCookie = await login(lara, DESKTOP_UA);
    const marioCookie = await login(mario, PHONE_UA);

    await revokeOthers(laraCookie);

    expect((await list(marioCookie)).statusCode).toBe(200);
  });

  it('13. só a atual: revoked 0', async () => {
    const email = await newUser('nina');
    const cookie = await login(email, DESKTOP_UA);

    const res = await revokeOthers(cookie);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ revoked: 0 });
  });

  it('sem sessão: 401 nas duas rotas de encerrar', async () => {
    expect(
      (await t.app.inject({ method: 'DELETE', url: '/api/account/sessions' })).statusCode,
    ).toBe(401);
    expect(
      (await t.app.inject({ method: 'DELETE', url: '/api/account/sessions/x' })).statusCode,
    ).toBe(401);
  });
});

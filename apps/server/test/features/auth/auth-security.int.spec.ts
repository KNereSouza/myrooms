import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

/**
 * Fase 2 da spec `auth-integracao.md`: segurança do cadastro (linhas 9 a 12). Ninguém escala
 * privilégio nem grava chaves pelo cadastro ou pelas rotas do Better Auth.
 */
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ auth: 'real' });
});
afterAll(() => t.close());

const invite = (email: string) => t.db.insert(schema.allowedEmails).values({ email, role: 'user' });

const userByEmail = async (email: string) => {
  const [row] = await t.db.select().from(schema.users).where(eq(schema.users.email, email));
  return row;
};

describe('9. privilégios e chaves não entram pelo cadastro', () => {
  it('claims do provedor e campos extras no corpo são ignorados', async () => {
    await invite('gabi@example.com');

    const login = await t.signInWithIdToken({
      email: 'gabi@example.com',
      name: 'Gabi',
      // Um provedor (ou cliente) malicioso tentando impor role e chaves.
      claims: { role: 'admin', publicKey: 'chave-forjada', banned: false },
      body: { role: 'admin', publicKey: 'chave-forjada', additionalData: { role: 'admin' } },
    });
    expect(login.statusCode).toBe(200);

    const user = await userByEmail('gabi@example.com');
    expect(user).toMatchObject({ role: 'user', publicKey: null, encryptedPrivateKey: null });
  });

  // Um campo por vez: o Better Auth recusa no primeiro proibido e esconderia os demais.
  it.each([
    ['role', 'admin'],
    ['banned', false],
    ['publicKey', 'chave-forjada'],
    ['encryptedPrivateKey', 'cofre-forjado'],
    ['keySalt', 'sal'],
    ['keyParams', 'pbkdf2-sha256$1'],
  ])('usuário logado não grava %s pelo /update-user', async (field, value) => {
    const email = `upd-${field.toLowerCase()}@example.com`;
    await invite(email);
    const login = await t.signInWithIdToken({ email, name: 'Upd' });

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/auth/update-user',
      headers: {
        cookie: login.cookie,
        origin: 'http://localhost:5173',
        'content-type': 'application/json',
      },
      payload: { [field]: value },
    });
    expect(res.statusCode).toBe(400);

    expect(await userByEmail(email)).toMatchObject({
      role: 'user',
      publicKey: null,
      encryptedPrivateKey: null,
      keySalt: null,
      keyParams: null,
    });
  });

  it('usuário comum não promove ninguém a admin pelo plugin admin', async () => {
    await invite('iris@example.com');
    await invite('joao@example.com');
    const iris = await t.signInWithIdToken({ email: 'iris@example.com', name: 'Iris' });
    await t.signInWithIdToken({ email: 'joao@example.com', name: 'Joao' });
    const joao = await userByEmail('joao@example.com');

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/auth/admin/set-role',
      headers: {
        cookie: iris.cookie,
        origin: 'http://localhost:5173',
        'content-type': 'application/json',
      },
      payload: { userId: joao?.id, role: 'admin' },
    });
    expect(res.statusCode).toBe(403);
    expect((await userByEmail('joao@example.com'))?.role).toBe('user');
  });
});

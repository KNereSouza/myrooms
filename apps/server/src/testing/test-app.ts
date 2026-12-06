import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { inject } from 'vitest';
import { buildApp } from '../app';
import type { AuthSession } from '../features/auth/index';
import { createDb, schema } from '../shared/db/index';
import { loadEnv } from '../shared/env';
import { createKv } from '../shared/kv/index';
import type { SessionResolver } from '../shared/middleware/index';
import { TEMPLATE_DB, withDatabase } from './global-setup';

export interface TestUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
  banned?: boolean;
}

export interface TestApp {
  app: Awaited<ReturnType<typeof buildApp>>;
  db: ReturnType<typeof createDb>['db'];
  kv: ReturnType<typeof createKv>;
  /** Cabeçalhos que fazem a requisição valer como este usuário (a sessão é simulada). */
  as(user: TestUser): Record<string, string>;
  /** Cria o usuário no banco (necessário para chaves estrangeiras como `added_by`). */
  seedUser(user: TestUser): Promise<void>;
  /** Abre o servidor numa porta livre e devolve a URL base (`ws://127.0.0.1:<porta>`). */
  listen(): Promise<string>;
  close(): Promise<void>;
}

const SESSION_HEADER = 'x-test-session';

/** Sessão simulada: o corpo vem em JSON no cabeçalho. Só o login social não é exercitado. */
const sessionFromHeader: SessionResolver = (headers) => {
  const raw = headers.get(SESSION_HEADER);
  if (!raw) {
    return Promise.resolve(null);
  }
  const user = JSON.parse(raw) as TestUser;
  return Promise.resolve({
    user: { ...user, banned: user.banned ?? false },
    session: { id: `session-${user.id}` },
  } as unknown as AuthSession);
};

/**
 * Sobe o app real (`buildApp`) contra um **banco próprio** (clone do modelo já migrado) e um
 * índice de banco do Valkey. Use em `*.int.spec.ts`; feche com `close()` no `afterAll`.
 */
export async function startTestApp(): Promise<TestApp> {
  const databaseName = `test_${randomUUID().replaceAll('-', '')}`;
  const adminUrl = inject('pgAdminUrl');
  const admin = new Pool({ connectionString: adminUrl });
  await admin.query(`CREATE DATABASE ${databaseName} TEMPLATE ${TEMPLATE_DB}`);
  await admin.end();

  const valkeyUrl = new URL(inject('valkeyUrl'));
  valkeyUrl.pathname = `/${Number(process.env.VITEST_POOL_ID ?? 0) % 16}`;

  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:5173',
    DATABASE_URL: withDatabase(adminUrl, databaseName),
    VALKEY_URL: valkeyUrl.toString(),
    BETTER_AUTH_URL: 'http://localhost:3000',
    BETTER_AUTH_SECRET: 'x'.repeat(32),
    LIVEKIT_URL: 'ws://localhost:7880',
    LIVEKIT_API_KEY: 'devkey',
    LIVEKIT_API_SECRET: 'y'.repeat(32),
    S3_BUCKET_NAME: 'bucket',
    S3_ACCESS_KEY_ID: 'a',
    S3_SECRET_ACCESS_KEY: 'b',
  });
  const { db, pool } = createDb(env.DATABASE_URL);
  const kv = createKv(env.VALKEY_URL);
  const app = await buildApp({ env, db, kv, logger: false, resolveSession: sessionFromHeader });
  await app.ready();

  return {
    app,
    db,
    kv,
    as: (user) => ({ [SESSION_HEADER]: JSON.stringify(user) }),
    async seedUser(user) {
      await db.insert(schema.users).values({
        id: user.id,
        email: user.email,
        name: user.email.split('@')[0] ?? 'teste',
        role: user.role,
      });
    },
    async listen() {
      await app.listen({ port: 0, host: '127.0.0.1' });
      const address = app.server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      return `ws://127.0.0.1:${port}`;
    },
    async close() {
      await app.close();
      await pool.end();
      kv.disconnect();
      const cleanup = new Pool({ connectionString: adminUrl });
      await cleanup.query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}

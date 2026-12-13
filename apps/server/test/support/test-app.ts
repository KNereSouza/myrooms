import { randomUUID } from 'node:crypto';
import type { TestHelpers } from 'better-auth/plugins';
import { testUtils } from 'better-auth/plugins';
import type { GoogleOptions } from 'better-auth/social-providers';
import { Pool } from 'pg';
import { inject } from 'vitest';
import { buildApp } from '../../src/app';
import type { AuthSession, CreateAuthOptions } from '../../src/features/auth/index';
import { createDb, schema } from '../../src/shared/db/index';
import { loadEnv } from '../../src/shared/env';
import { createKv } from '../../src/shared/kv/index';
import type { SessionResolver } from '../../src/shared/middleware/index';
import { TEMPLATE_DB, withDatabase } from './global-setup';

export interface TestUser {
  id: string;
  email: string;
  /** Nome mostrado (a sessão real o traz; só quem precisa dele no teste o informa). */
  name?: string;
  role: 'user' | 'admin';
  banned?: boolean;
}

export interface StartTestAppOptions {
  /**
   * `fake` (padrão): sessão simulada por cabeçalho (`as()`), para testar rotas e regras.
   * `real`: Better Auth de verdade (cookie assinado, tabela `sessions`), com `testUtils` e login por
   * `idToken` (`authTest`, `signInWithIdToken`). Ver `.agents/specs/auth-integracao.md`.
   */
  auth?: 'fake' | 'real';
  /** Sobrescreve variáveis de ambiente do app (ex.: `NODE_ENV`, `RATE_LIMIT_PER_MINUTE`). */
  env?: Record<string, string>;
}

export interface IdTokenLogin {
  email: string;
  name: string;
  /** Id da conta no provedor. Padrão: derivado do e-mail. */
  providerId?: string;
  /** Claims extras no idToken (um provedor hostil), para testar que são ignorados. */
  claims?: Record<string, unknown>;
  /** Campos extras no corpo do `sign-in/social` (um cliente hostil). */
  body?: Record<string, unknown>;
  /** Query string do `sign-in/social` (ex.: `?client_id=electron&state=…`). */
  query?: string;
  /** Cabeçalhos da requisição (ex.: `origin`, `cookie`); sobrescrevem o padrão. */
  headers?: Record<string, string>;
}

export interface IdTokenLoginResult {
  statusCode: number;
  body: unknown;
  /** Cookies da resposta no formato do cabeçalho `cookie` (pronto para reenviar). */
  cookie: string;
}

export interface GithubLogin {
  /** Para onde o login deve voltar (`callbackURL` do pedido). */
  callbackURL: string;
  /** Query string do `sign-in/social` (ex.: `?client_id=electron&state=…`). */
  query?: string;
  /** `Origin` do pedido. Padrão: a web configurada. */
  origin?: string;
  /** Troca o `state` por um inválido no callback (simula adulteração). */
  tamperState?: boolean;
}

export interface GithubLoginResult {
  startStatus: number;
  callbackStatus: number;
  /** Cabeçalho `location` do callback (para onde o navegador seria enviado). */
  location: string;
  /** Cookies acumulados do fluxo, prontos para o cabeçalho `cookie`. */
  cookie: string;
  /** `Set-Cookie` bruto do callback. */
  setCookies: string[];
}

export interface TestApp {
  app: Awaited<ReturnType<typeof buildApp>>;
  db: ReturnType<typeof createDb>['db'];
  kv: ReturnType<typeof createKv>;
  /** Cabeçalhos que fazem a requisição valer como este usuário (a sessão é simulada). */
  as(user: TestUser): Record<string, string>;
  /** Cria o usuário no banco (necessário para chaves estrangeiras como `added_by`). */
  seedUser(user: TestUser): Promise<void>;
  /** Auxiliares do `testUtils` do Better Auth (só com `auth: 'real'`). */
  authTest: TestHelpers;
  /** Faz o login social do Google por `idToken`, sem rede (só com `auth: 'real'`). */
  signInWithIdToken(login: IdTokenLogin): Promise<IdTokenLoginResult>;
  /** Fluxo OAuth de redirect pelo GitHub (use com `fakeGithub()`; só com `auth: 'real'`). */
  signInWithGithub(login: GithubLogin): Promise<GithubLoginResult>;
  /** Abre o servidor numa porta livre e devolve a URL base (`ws://127.0.0.1:<porta>`). */
  listen(): Promise<string>;
  close(): Promise<void>;
}

const SESSION_HEADER = 'x-test-session';

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Login do Google sem rede: o "idToken" é um JSON com os dados da conta, sempre válido. */
const realAuthOptions: CreateAuthOptions = {
  plugins: [testUtils()],
  googleOverrides: {
    verifyIdToken: () => Promise.resolve(true),
    getUserInfo: (tokens) => {
      const claims = JSON.parse(tokens.idToken ?? '{}') as {
        sub: string;
        email: string;
        name: string;
      };
      return Promise.resolve({
        user: { id: claims.sub, email: claims.email, name: claims.name, emailVerified: true },
        data: claims,
      } as unknown as Awaited<ReturnType<NonNullable<GoogleOptions['getUserInfo']>>>);
    },
  },
};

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
export async function startTestApp(options: StartTestAppOptions = {}): Promise<TestApp> {
  const real = options.auth === 'real';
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
    ...(real
      ? {
          GOOGLE_CLIENT_ID: 'test-client',
          GOOGLE_CLIENT_SECRET: 'test-secret',
          GITHUB_CLIENT_ID: 'test-github',
          GITHUB_CLIENT_SECRET: 'test-github-secret',
        }
      : {}),
    ...options.env,
  });
  const { db, pool } = createDb(env.DATABASE_URL);
  const kv = createKv(env.VALKEY_URL);
  const app = await buildApp({
    env,
    db,
    kv,
    logger: false,
    ...(real ? { authOptions: realAuthOptions } : { resolveSession: sessionFromHeader }),
  });
  await app.ready();

  const authTest = real
    ? ((await app.services.auth.$context) as unknown as { test: TestHelpers }).test
    : (undefined as unknown as TestHelpers);

  return {
    app,
    db,
    kv,
    authTest,
    async signInWithGithub(login) {
      const start = await app.inject({
        method: 'POST',
        url: `/api/auth/sign-in/social${login.query ?? ''}`,
        headers: {
          origin: login.origin ?? env.CORS_ORIGINS[0] ?? '',
          'content-type': 'application/json',
        },
        payload: { provider: 'github', callbackURL: login.callbackURL },
      });
      const authorizeUrl = (start.json() as { url?: string }).url ?? 'http://invalido';
      const state = login.tamperState
        ? 'estado-falso'
        : (new URL(authorizeUrl).searchParams.get('state') ?? '');
      const jar = new Map(start.cookies.map((c) => [c.name, c.value]));

      const callback = await app.inject({
        method: 'GET',
        url: `/api/auth/callback/github?code=codigo-falso&state=${encodeURIComponent(state)}`,
        headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
      });
      for (const c of callback.cookies) {
        if (c.value) {
          jar.set(c.name, c.value);
        } else {
          jar.delete(c.name);
        }
      }
      return {
        startStatus: start.statusCode,
        callbackStatus: callback.statusCode,
        location: String(callback.headers.location ?? ''),
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        setCookies: [callback.headers['set-cookie']].flat().filter((c): c is string => Boolean(c)),
      };
    },
    async signInWithIdToken(login) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/auth/sign-in/social${login.query ?? ''}`,
        headers: {
          origin: env.CORS_ORIGINS[0] ?? '',
          'content-type': 'application/json',
          ...login.headers,
        },
        payload: {
          ...login.body,
          provider: 'google',
          idToken: {
            token: JSON.stringify({
              ...login.claims,
              sub: login.providerId ?? login.email,
              email: login.email,
              name: login.name,
            }),
          },
        },
      });
      return {
        statusCode: res.statusCode,
        body: res.body ? safeJson(res.body) : null,
        cookie: res.cookies.map((c) => `${c.name}=${c.value}`).join('; '),
      };
    },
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
      // O DROP ... FORCE abaixo pode derrubar uma conexão que ainda está fechando (57P01): é esperado.
      pool.on('error', () => undefined);
      await pool.end();
      kv.disconnect();
      const cleanup = new Pool({ connectionString: adminUrl });
      await cleanup.query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}

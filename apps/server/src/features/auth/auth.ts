import { electron } from '@better-auth/electron';
import { expo } from '@better-auth/expo';
import { type BetterAuthPlugin, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';
import { admin } from 'better-auth/plugins/admin';
import type { GoogleOptions } from 'better-auth/social-providers';
import { eq } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';
import type { Env } from '../../shared/env';
import { type AllowlistLookup, resolveAllowedRole } from './allowlist-guard';
import { DESKTOP_CLIENT_ID, DESKTOP_SCHEME, withDesktopReturn } from './desktop-sign-in';

export const MOBILE_SCHEME = 'myrooms://';

/**
 * Costura para testes (spec `auth-integracao.md`). Em produção fica **vazia**: só o harness de
 * `src/testing` passa algo aqui.
 */
export interface CreateAuthOptions {
  /** Plugins extras (o harness passa `testUtils()` para criar sessões reais). */
  plugins?: BetterAuthPlugin[];
  /** Avisado depois que um admin bane alguém com sucesso (o gateway fecha os sockets do banido). */
  onUserBanned?: (userId: string) => void;
  /** Substitui a verificação do `idToken` do Google, para logar sem rede nem conta real. */
  googleOverrides?: Pick<GoogleOptions, 'verifyIdToken' | 'getUserInfo'>;
}

function socialProviders(env: Env, overrides?: CreateAuthOptions['googleOverrides']) {
  return {
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            ...overrides,
          },
        }
      : {}),
    ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
      : {}),
  };
}

/** Consulta à allowlist no Postgres, no formato esperado por `resolveAllowedRole`. */
export function createAllowlistLookup(db: Db): AllowlistLookup {
  return async (email) => {
    const [row] = await db
      .select({ email: schema.allowedEmails.email, role: schema.allowedEmails.role })
      .from(schema.allowedEmails)
      .where(eq(schema.allowedEmails.email, email))
      .limit(1);
    return row ?? null;
  };
}

/**
 * Instância do Better Auth: SSO Google/GitHub, plugins admin, Expo (mobile) e Electron (desktop) e
 * o hook de allowlist.
 */
export function createAuth(db: Db, env: Env, options: CreateAuthOptions = {}) {
  const lookup = createAllowlistLookup(db);

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    basePath: '/api/auth',
    // `<scheme>:/` é a origem que o processo main do desktop envia (plugin Electron).
    trustedOrigins: [...env.CORS_ORIGINS, MOBILE_SCHEME, `${DESKTOP_SCHEME}:/`],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    // `updatedAt` da sessão é o "último uso" da tela de sessões: no máximo uma escrita por hora.
    session: { updateAge: 60 * 60 },
    // Apenas SSO (Google/GitHub). Sem e-mail/senha.
    emailAndPassword: { enabled: false },
    socialProviders: socialProviders(env, options.googleOverrides),
    account: {
      accountLinking: { enabled: true, trustedProviders: ['google', 'github'] },
    },
    user: {
      additionalFields: {
        // Material E2EE: gravado apenas por rotas próprias (features/users), nunca via signup.
        publicKey: { type: 'string', required: false, input: false },
        encryptedPrivateKey: { type: 'string', required: false, input: false, returned: false },
        keySalt: { type: 'string', required: false, input: false, returned: false },
        keyParams: { type: 'string', required: false, input: false, returned: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Allowlist: bloqueia qualquer cadastro cujo e-mail não esteja em allowed_emails.
          // O erro de domínio (`EmailNotAllowedError`) sobe **como está**, não como `APIError`: o
          // Better Auth repassa `APIError` cru (403 na tela da API), mas converte um erro comum
          // em `?error=unable_to_create_user` no redirect de volta ao app (contrato do api.md).
          before: async (user) => {
            const role = await resolveAllowedRole(user.email, lookup);
            return { data: { ...user, role } };
          },
        },
      },
    },
    hooks: {
      // Login iniciado pelo desktop volta para a página que reabre o app (ver desktop-sign-in.ts).
      before: createAuthMiddleware((ctx) => {
        const body = withDesktopReturn(ctx.path, ctx.query, ctx.body, env.BETTER_AUTH_URL);
        return Promise.resolve(body ? { context: { ...ctx, body } } : undefined);
      }),
      after: createAuthMiddleware((ctx) => {
        const banned = ctx.path === '/admin/ban-user' && !(ctx.context.returned instanceof Error);
        const userId = (ctx.body as { userId?: unknown } | undefined)?.userId;
        if (banned && typeof userId === 'string') {
          options.onUserBanned?.(userId);
        }
        return Promise.resolve();
      }),
    },
    plugins: [
      admin({ defaultRole: 'user', adminRoles: ['admin'] }),
      expo(),
      electron({ clientID: DESKTOP_CLIENT_ID }),
      ...(options.plugins ?? []),
    ],
    telemetry: { enabled: false },
    // Limitador próprio do Better Auth (as rotas /api/auth ficam fora do limite global).
    rateLimit: {
      enabled: env.NODE_ENV !== 'test',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/social': { window: 60, max: 10 },
      },
    },
    advanced: {
      // O adaptador (`authRoutes`) já põe em `X-Forwarded-For` o IP que o Fastify resolveu
      // (`TRUST_PROXY`), então o cabeçalho é sempre confiável aqui.
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
      defaultCookieAttributes: { sameSite: 'lax', httpOnly: true },
      // Explícito: por padrão o Better Auth desliga a checagem de origem/CSRF em ambiente de teste,
      // o que esconderia regressões. Em produção já era `false`.
      disableOriginCheck: false,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;

import { expo } from '@better-auth/expo';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { admin } from 'better-auth/plugins/admin';
import { eq } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';
import type { Env } from '../../shared/env';
import { type AllowlistLookup, EmailNotAllowedError, resolveAllowedRole } from './allowlist-guard';

export const MOBILE_SCHEME = 'myrooms://';

function socialProviders(env: Env) {
  return {
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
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

/** Instância do Better Auth: SSO Google/GitHub, plugin admin, Expo e o hook de allowlist. */
export function createAuth(db: Db, env: Env) {
  const lookup = createAllowlistLookup(db);

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    basePath: '/api/auth',
    trustedOrigins: [...env.CORS_ORIGINS, MOBILE_SCHEME],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    // Apenas SSO (Google/GitHub). Sem e-mail/senha.
    emailAndPassword: { enabled: false },
    socialProviders: socialProviders(env),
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
          before: async (user) => {
            try {
              const role = await resolveAllowedRole(user.email, lookup);
              return { data: { ...user, role } };
            } catch (error) {
              if (error instanceof EmailNotAllowedError) {
                throw new APIError('FORBIDDEN', { message: error.message });
              }
              throw error;
            }
          },
        },
      },
    },
    plugins: [admin({ defaultRole: 'user', adminRoles: ['admin'] }), expo()],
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
      // Atrás de proxy confiável, o IP real vem do cabeçalho; senão, do socket.
      ipAddress: env.TRUST_PROXY ? { ipAddressHeaders: ['x-forwarded-for'] } : {},
      defaultCookieAttributes: { sameSite: 'lax', httpOnly: true },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;

import {
  CALL_TOKEN_TTL_DEFAULT_SECONDS,
  CALL_TOKEN_TTL_MAX_SECONDS,
  CALL_TOKEN_TTL_MIN_SECONDS,
} from '@myrooms/shared-types';
import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  // `::` escuta em IPv4 e IPv6. Com `0.0.0.0` (só IPv4), clientes que resolvem `localhost`
  // para `::1` (simulador iOS, alguns navegadores) ficam pendurados.
  SERVER_HOST: z.string().default('::'),
  SERVER_PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: csv,
  /** Só `true` atrás de um proxy reverso confiável (senão o IP do cliente pode ser forjado). */
  TRUST_PROXY: z.stringbool().default(false),
  /**
   * Requisições por minuto por IP nas rotas da API (as de auth têm limite próprio do Better Auth).
   */
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),

  DATABASE_URL: z.url(),
  VALKEY_URL: z.url(),

  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  INITIAL_ADMIN_EMAIL: z.email().optional(),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GITHUB_CLIENT_ID: z.string().default(''),
  GITHUB_CLIENT_SECRET: z.string().default(''),

  LIVEKIT_URL: z.string().min(1),
  LIVEKIT_API_KEY: z.string().min(1),
  LIVEKIT_API_SECRET: z.string().min(32),

  /** Validade do token de entrada na chamada (curto: o LiveKit só o usa para entrar). */
  CALL_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(CALL_TOKEN_TTL_MIN_SECONDS)
    .max(CALL_TOKEN_TTL_MAX_SECONDS)
    .default(CALL_TOKEN_TTL_DEFAULT_SECONDS),
  /** URL do LiveKit que os clientes enxergam (ws ou wss); sem ela vale o `LIVEKIT_URL`. */
  LIVEKIT_PUBLIC_URL: z.url({ protocol: /^wss?$/ }).optional(),

  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET_NAME: z.string().min(3),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z.stringbool().default(false),
  S3_PRESIGN_EXPIRES_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
  /** `storage:sweep`: só apaga órfãos mais velhos que isso (no mínimo 2 h: um envio leva até 1 h). */
  ATTACHMENT_ORPHAN_HOURS: z.coerce.number().int().min(2).max(720).default(24),
});

export type Env = z.infer<typeof envSchema>;

/** Valida `process.env` uma única vez no boot; falha rápido com mensagem legível. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Strings vazias contam como "não definido" para que defaults/optional funcionem.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  const parsed = envSchema.safeParse(cleaned);
  if (!parsed.success) {
    throw new Error(`Variáveis de ambiente inválidas:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

import { buildApp } from './app';
import { seedInitialAdmin } from './features/auth/index';
import { createDb } from './shared/db/index';
import { loadEnv } from './shared/env';
import { createKv } from './shared/kv/index';
import { createLogger } from './shared/logger';

const env = loadEnv();
const logger = createLogger(env);
const { db, pool } = createDb(env.DATABASE_URL);
const kv = createKv(env.VALKEY_URL);

await kv.connect();
await seedInitialAdmin(db, env.INITIAL_ADMIN_EMAIL, logger);

const app = await buildApp({ env, db, kv, logger });

const shutdown = async (signal: string) => {
  logger.info({ signal }, 'encerrando servidor');
  await app.close();
  await Promise.allSettled([pool.end(), kv.quit()]);
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ host: env.SERVER_HOST, port: env.SERVER_PORT });

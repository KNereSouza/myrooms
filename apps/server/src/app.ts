import cors from '@fastify/cors';
import Fastify from 'fastify';
import { authRoutes, createAuth } from './features/auth/index';
import { createStorageService } from './features/storage/index';
import type { Db } from './shared/db/index';
import type { Env } from './shared/env';
import type { Kv } from './shared/kv/index';
import type { Logger } from './shared/logger';
import { ConnectionRegistry, wsGateway } from './shared/ws/index';

export interface AppDeps {
  env: Env;
  db: Db;
  kv: Kv;
  logger: Logger;
}

export async function buildApp({ env, db, kv, logger }: AppDeps) {
  const app = Fastify({ loggerInstance: logger, trustProxy: true });

  const auth = createAuth(db, env);
  const storage = createStorageService({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    bucket: env.S3_BUCKET_NAME,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    expiresInSeconds: env.S3_PRESIGN_EXPIRES_SECONDS,
  });
  const registry = new ConnectionRegistry();

  app.decorateRequest('session', null);
  app.decorate('services', { auth, storage, registry });

  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(authRoutes, { auth, baseUrl: env.BETTER_AUTH_URL });
  await app.register(wsGateway, { auth, kv, registry });

  // Features (registrar aqui conforme forem implementadas):
  // await app.register(adminRoutes, { prefix: '/api/admin' });
  // await app.register(friendsRoutes, { prefix: '/api/friends' });
  // ...

  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    services: {
      auth: ReturnType<typeof createAuth>;
      storage: ReturnType<typeof createStorageService>;
      registry: ConnectionRegistry;
    };
  }
}

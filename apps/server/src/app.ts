import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { ServerWsEvent } from '@myrooms/shared-types';
import Fastify from 'fastify';
import { accountRoutes, createAccountService, drizzleAccountStore } from './features/account/index';
import { adminRoutes, createAdminService, drizzleAllowlistStore } from './features/admin/index';
import {
  authRoutes,
  type CreateAuthOptions,
  createAuth,
  desktopSignInRoutes,
} from './features/auth/index';
import {
  callsRoutes,
  callWebhookRoutes,
  createCallEnder,
  createCallEvents,
  createCallState,
  createCallsService,
  createLiveKitAdmin,
} from './features/calls/index';
import {
  createFriendsService,
  createPresenceService,
  drizzleFriendsStore,
  friendsRoutes,
} from './features/friends/index';
import {
  createMessagesService,
  drizzleMessagesStore,
  messagesRoutes,
} from './features/messages/index';
import { createRoomsService, drizzleRoomsStore, roomsRoutes } from './features/rooms/index';
import {
  createPresignService,
  createRoomPurger,
  createStorageService,
  createUploadRegistry,
  storageRoutes,
} from './features/storage/index';
import { createUsersService, drizzleUsersStore, usersRoutes } from './features/users/index';
import type { Db } from './shared/db/index';
import type { Env } from './shared/env';
import { errorHandlers } from './shared/http/index';
import { getPresences, type Kv } from './shared/kv/index';
import type { Logger } from './shared/logger';
import { betterAuthSessionResolver, type SessionResolver } from './shared/middleware/index';
import { ConnectionRegistry, WS_CLOSE, WS_REASON, wsGateway } from './shared/ws/index';

export interface AppDeps {
  env: Env;
  db: Db;
  kv: Kv;
  logger: Logger | false;
  /** Substitui a resolução de sessão do Better Auth (testes). */
  resolveSession?: SessionResolver | undefined;
  /** Costura de testes do Better Auth (plugins extras, login por idToken). Vazia em produção. */
  authOptions?: CreateAuthOptions | undefined;
}

/** Rotas fora do limite global: health check e Better Auth (que tem limitador próprio). */
const RATE_LIMIT_EXEMPT = ['/health', '/api/auth/'];

/**
 * Monta o app Fastify com plugins de segurança, rotas e WS. Não abre porta (o `index.ts` faz o
 * `listen`).
 */
export async function buildApp({ env, db, kv, logger, resolveSession, authOptions }: AppDeps) {
  const app = Fastify({
    ...(logger ? { loggerInstance: logger } : { logger: false }),
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
  });

  const registry = new ConnectionRegistry();
  const auth = createAuth(db, env, {
    ...authOptions,
    onUserBanned: (userId) => registry.closeUser(userId, WS_CLOSE.forbidden, WS_REASON.banned),
  });
  const sessions = resolveSession ?? betterAuthSessionResolver(auth);
  const storage = createStorageService({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    bucket: env.S3_BUCKET_NAME,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    expiresInSeconds: env.S3_PRESIGN_EXPIRES_SECONDS,
  });
  const friendsStore = drizzleFriendsStore(db);
  const roomsStore = drizzleRoomsStore(db);
  const notify = (userId: string, event: ServerWsEvent) => registry.sendToUser(userId, event);
  const uploads = createUploadRegistry(kv);
  const callState = createCallState(kv);
  const livekit = createLiveKitAdmin({
    url: env.LIVEKIT_URL,
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
  });
  const endCall = createCallEnder({ state: callState, livekit, notify, logger: app.log });
  const messagesStore = drizzleMessagesStore(db);
  const messages = createMessagesService({
    store: messagesStore,
    rooms: roomsStore,
    kv,
    friendIds: (userId) => friendsStore.acceptedFriendIds(userId),
    notify,
    attachments: {
      lookup: (key) => uploads.lookup(key),
      consume: (key) => uploads.consume(key),
      objectSize: async (key) => (await storage.headObject(key))?.size ?? null,
    },
  });

  app.decorateRequest('session', null);
  app.decorate('services', { auth, storage, registry });

  await app.register(errorHandlers);
  await app.register(helmet);
  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_PER_MINUTE,
    timeWindow: '1 minute',
    // Estado compartilhado no Valkey (várias instâncias); em teste, memória.
    ...(env.NODE_ENV === 'test' ? {} : { redis: kv }),
    allowList: (request) => RATE_LIMIT_EXEMPT.some((prefix) => request.url.startsWith(prefix)),
  });

  app.get('/health', () => ({ status: 'ok' }));
  await app.register(authRoutes, { auth, baseUrl: env.BETTER_AUTH_URL });
  await app.register(desktopSignInRoutes);
  await app.register(wsGateway, {
    resolveSession: sessions,
    registry,
    chat: {
      send: (userId, input) => messages.send(userId, input),
      typing: (userId, roomId) => messages.typing(userId, roomId),
    },
    presence: createPresenceService({
      kv,
      store: friendsStore,
      notify: (userId, event) => registry.sendToUser(userId, event),
    }),
    allowedOrigins: env.CORS_ORIGINS,
  });
  await app.register(usersRoutes, {
    prefix: '/api/users',
    resolveSession: sessions,
    service: createUsersService({ users: drizzleUsersStore(db) }),
    kv,
  });

  await app.register(accountRoutes, {
    prefix: '/api/account',
    resolveSession: sessions,
    service: createAccountService({
      store: drizzleAccountStore(db),
      onRevoked: (userId, ids) =>
        registry.closeSessions(userId, ids, WS_CLOSE.unauthorized, WS_REASON.sessionRevoked),
    }),
  });

  await app.register(adminRoutes, {
    prefix: '/api/admin',
    resolveSession: sessions,
    service: createAdminService({ allowlist: drizzleAllowlistStore(db) }),
  });

  await app.register(friendsRoutes, {
    prefix: '/api/friends',
    resolveSession: sessions,
    service: createFriendsService({
      store: friendsStore,
      notify: (userId, event) => registry.sendToUser(userId, event),
      presenceOf: (userIds) => getPresences(kv, userIds),
    }),
    kv,
  });

  await app.register(roomsRoutes, {
    prefix: '/api/rooms',
    resolveSession: sessions,
    service: createRoomsService({
      store: roomsStore,
      notify: (userId, event) => registry.sendToUser(userId, event),
      friendIds: (userId) => friendsStore.acceptedFriendIds(userId),
      purgeFiles: createRoomPurger({ storage, logger: app.log }),
      endCall,
    }),
    kv,
  });

  await app.register(messagesRoutes, {
    prefix: '/api/rooms',
    resolveSession: sessions,
    service: messages,
  });

  await app.register(storageRoutes, {
    prefix: '/api/storage',
    resolveSession: sessions,
    service: createPresignService({
      storage,
      rooms: roomsStore,
      attachments: messagesStore,
      friendIds: (userId) => friendsStore.acceptedFriendIds(userId),
      uploads,
    }),
    kv,
  });

  await app.register(callsRoutes, {
    prefix: '/api/calls',
    resolveSession: sessions,
    service: createCallsService({
      rooms: roomsStore,
      friendIds: (userId) => friendsStore.acceptedFriendIds(userId),
      livekit,
      url: env.LIVEKIT_PUBLIC_URL ?? env.LIVEKIT_URL,
      apiKey: env.LIVEKIT_API_KEY,
      apiSecret: env.LIVEKIT_API_SECRET,
      ttlSeconds: env.CALL_TOKEN_TTL_SECONDS,
    }),
    kv,
    state: callState,
    roomIdsOf: async (userId) => (await roomsStore.listFor(userId)).map((room) => room.id),
  });

  await app.register(callWebhookRoutes, {
    prefix: '/api/calls',
    events: createCallEvents({
      state: callState,
      rooms: roomsStore,
      notify,
      apiKey: env.LIVEKIT_API_KEY,
      apiSecret: env.LIVEKIT_API_SECRET,
    }),
  });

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

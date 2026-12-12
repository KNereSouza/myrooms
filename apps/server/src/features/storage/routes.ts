import type { FastifyPluginCallback } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { PresignService } from './presign-service';

export interface StorageRoutesOptions {
  resolveSession: SessionResolver;
  service: PresignService;
  kv: Kv;
}

/** Pedidos de URL assinada por pessoa, por minuto. */
const PRESIGNS_PER_MINUTE = 30;

/** `/api/storage/*` — sessão em todas as rotas. */
export const storageRoutes: FastifyPluginCallback<StorageRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.post('/presign', async (request) => {
    const userId = sessionUserId(request);
    if (!(await withinLimit(opts.kv, `presign:${userId}`, PRESIGNS_PER_MINUTE, 60))) {
      throw new HttpError(429, 'RATE_LIMITED', 'muitos pedidos; tente em instantes');
    }
    return opts.service.presign(userId, request.body);
  });

  done();
};

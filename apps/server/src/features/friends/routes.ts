import type { FastifyPluginCallback } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { FriendsService } from './friends-service';

export interface FriendsRoutesOptions {
  resolveSession: SessionResolver;
  service: FriendsService;
  kv: Kv;
}

/** Pedidos de amizade por usuário, por minuto. */
const REQUESTS_PER_MINUTE = 10;

/** `/api/friends/*` — sessão em todas as rotas. */
export const friendsRoutes: FastifyPluginCallback<FriendsRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.post('/requests', async (request, reply) => {
    const userId = sessionUserId(request);
    if (!(await withinLimit(opts.kv, `friend-request:${userId}`, REQUESTS_PER_MINUTE, 60))) {
      throw new HttpError(429, 'RATE_LIMITED', 'muitos pedidos; tente em instantes');
    }
    const { friendship, accepted } = await opts.service.request(userId, request.body);
    return reply.status(accepted ? 200 : 201).send(friendship);
  });

  done();
};

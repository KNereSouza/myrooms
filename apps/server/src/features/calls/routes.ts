import type { FastifyPluginCallback } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { CallsService } from './calls-service';

export interface CallsRoutesOptions {
  resolveSession: SessionResolver;
  service: CallsService;
  kv: Kv;
}

/** Pedidos de token por pessoa, por minuto. */
const TOKENS_PER_MINUTE = 20;

/** `/api/calls/*` — sessão em todas as rotas. */
export const callsRoutes: FastifyPluginCallback<CallsRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.post('/token', async (request) => {
    const userId = sessionUserId(request);
    if (!(await withinLimit(opts.kv, `calltoken:${userId}`, TOKENS_PER_MINUTE, 60))) {
      throw new HttpError(429, 'RATE_LIMITED', 'muitos pedidos; tente em instantes');
    }
    const name = request.session?.user.name ?? '';
    return opts.service.token({ id: userId, name }, request.body);
  });

  done();
};

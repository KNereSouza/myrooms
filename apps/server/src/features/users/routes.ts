import type { FastifyPluginCallback } from 'fastify';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { UsersService } from './users-service';

export interface UsersRoutesOptions {
  resolveSession: SessionResolver;
  service: UsersService;
}

/** `/api/users/*` — tudo autenticado. */
export const usersRoutes: FastifyPluginCallback<UsersRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.get('/me', (request) => opts.service.getMe(sessionUserId(request)));

  app.post('/me/keys', async (request, reply) => {
    await opts.service.uploadKeys(sessionUserId(request), request.body);
    return reply.status(204).send();
  });
  done();
};

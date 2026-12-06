import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { AccountService } from './account-service';

export interface AccountRoutesOptions {
  resolveSession: SessionResolver;
  service: AccountService;
}

/** Id da sessão do cookie que fez a chamada. */
function currentSessionId(request: FastifyRequest): string {
  const id = request.session?.session.id;
  if (!id) {
    throw new HttpError(401, 'UNAUTHORIZED');
  }
  return id;
}

/** `/api/account/*` — sessão em todas as rotas. */
export const accountRoutes: FastifyPluginCallback<AccountRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.get('/sessions', (request) =>
    opts.service.listSessions(sessionUserId(request), currentSessionId(request)),
  );

  app.delete('/sessions', (request) =>
    opts.service.revokeOthers(sessionUserId(request), currentSessionId(request)),
  );

  app.delete<{ Params: { id: string } }>('/sessions/:id', async (request, reply) => {
    await opts.service.revokeSession(
      sessionUserId(request),
      currentSessionId(request),
      request.params.id,
    );
    return reply.status(204).send();
  });

  done();
};

import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { requireAdmin, requireSession, type SessionResolver } from '../../shared/middleware/index';
import type { Actor, AdminService } from './admin-service';

export interface AdminRoutesOptions {
  resolveSession: SessionResolver;
  service: AdminService;
}

/** Quem está agindo. Só chame depois de `requireSession`. */
function actorOf(request: FastifyRequest): Actor {
  const user = request.session?.user;
  if (!user) {
    throw new HttpError(401, 'UNAUTHORIZED');
  }
  return { id: user.id, email: user.email };
}

/** `/api/admin/*` — sessão + role admin em todas as rotas. */
export const adminRoutes: FastifyPluginCallback<AdminRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));
  app.addHook('preHandler', requireAdmin());

  app.get('/allowlist', () => opts.service.listAllowlist());

  app.post('/allowlist', async (request, reply) => {
    const created = await opts.service.invite(actorOf(request), request.body);
    return reply.status(201).send(created);
  });

  app.delete<{ Params: { id: string } }>('/allowlist/:id', async (request, reply) => {
    await opts.service.remove(actorOf(request), request.params.id);
    return reply.status(204).send();
  });

  done();
};
